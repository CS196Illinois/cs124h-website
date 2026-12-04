"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useSession } from "next-auth/react";
import QRCode from "qrcode";
import { MagnifyingGlassIcon, ArrowSquareOutIcon, X } from "@phosphor-icons/react";
import { useUndo } from "../UndoProvider";
import { formatLocalDateTime, datetimeLocalToISO, defaultEventTimes } from "../../lib/dateFormat";
import styles from "./dashboard.module.css";
import panelStyles from "./EventsPanel.module.css";
import EventAudiencePicker from "./EventAudiencePicker";
import EventHostsPicker from "./EventHostsPicker";
import { roleLabel, SHEET_ACCESS_SESSION_ROLES } from "../../lib/roles";
import { isStaffAudience, STAFF_AUDIENCE } from "../../lib/eventAudience";
import { CHECKIN_NETID_MAX, EVENT_TEXT_MAX } from "../../lib/fieldRules";
import { checkInWindowClosed } from "../../lib/checkInWindow";

// Only these roles see "Open Attendance Sheet"; everyone else would hit an access prompt.
const SHEET_ACCESS_ROLES = SHEET_ACCESS_SESSION_ROLES;

function timeAgo(isoString) {
  const seconds = Math.max(Math.round((Date.now() - new Date(isoString).getTime()) / 1000), 0);
  if (seconds < 60) return "just now";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.round(hours / 24)}d ago`;
}

function audienceSummary(event) {
  const values = Array.isArray(event.audience_values) ? event.audience_values : [];
  if (!event.audience_type || event.audience_type === "all") return "Open to everyone in the course";
  if (event.audience_type === "people") return `${values.length} selected ${values.length === 1 ? "person" : "people"}`;
  if (isStaffAudience(event)) return "Open to all staff";
  if (event.audience_type === "roles") return `Open to: ${values.map(roleLabel).join(", ")}`;
  if (event.audience_type === "groups") return `Groups: ${values.join(", ")}`;
  return "Restricted audience";
}

export default function EventsPanel() {
  const { scheduleUndo } = useUndo();
  const { data: session } = useSession();
  const [events, setEvents]         = useState([]);
  const [loading, setLoading]       = useState(true);
  const [expandedId, setExpandedId] = useState(null); // event whose attendees are shown
  const [attendees, setAttendees]   = useState({});   // eventId → [{ net_id, checked_in_at }]
  const [sheetSync, setSheetSync]   = useState({});   // eventId → "syncing" | "synced" | "failed"
  const [enlargedId, setEnlargedId] = useState(null);  // event whose code is shown full-screen
  const [qrDataUrl, setQrDataUrl]   = useState(null);  // QR code for the enlarged event's check-in link
  const [sheetUrl, setSheetUrl]     = useState(null);  // shared attendance sheet, if this role has access
  const [roster, setRoster]         = useState([]);   // full roster, for the add-attendee autocomplete
  const [rosterLoading, setRosterLoading] = useState(true);
  const [addInputs, setAddInputs]   = useState({});   // eventId → in-progress net_id text
  const [addErrors, setAddErrors]   = useState({});   // eventId → error message from the last add attempt

  // Create-event modal
  const [showModal, setShowModal]   = useState(false);
  const [audienceEvent, setAudienceEvent] = useState(null);
  const [hostsEvent, setHostsEvent] = useState(null);
  const [form, setForm]             = useState({ title: "", description: "", location: "", presenter: "", start_time: "", end_time: "", audience_type: "all", audience_values: [], hosts: [] });
  const [formError, setFormError]   = useState("");
  const [formLoading, setFormLoading] = useState(false);

  // Live rotating codes: eventId → { code, nextCode, expiresAt, expiresIn }
  const [liveCodes, setLiveCodes]   = useState({});
  const rotateTimers                = useRef({}); // eventId → pending rotation setTimeout id
  const tickRef                     = useRef(null);

  // ── Data fetching ──────────────────────────────────────────────

  const fetchEvents = useCallback(async () => {
    setLoading(true);
    const res = await fetch("/api/events");
    if (res.ok) setEvents(await res.json());
    setLoading(false);
  }, []);

  useEffect(() => { fetchEvents(); }, [fetchEvents]);

  // Same as fetchEvents but without the loading-spinner flash - for
  // refreshing sync-status fields in the background without hiding the
  // table the user is currently looking at.
  const refreshEvents = useCallback(async () => {
    const res = await fetch("/api/events");
    if (res.ok) setEvents(await res.json());
  }, []);

  // Refresh often enough to reflect automatic end-time closure while a staff
  // member is watching the event list.
  useEffect(() => {
    const timer = setInterval(refreshEvents, 30000);
    return () => clearInterval(timer);
  }, [refreshEvents]);

  // Roster, for the add-attendee autocomplete - fetched once since this
  // panel is staff-only and GET /api/users is available to any signed-in
  // role.
  useEffect(() => {
    fetch("/api/users").then(async (res) => {
      if (res.ok) setRoster(await res.json());
    }).catch(() => {}).finally(() => setRosterLoading(false));
  }, []);

  // Only roles with standing Editor access to the sheet get a link to it -
  // ask the server (which knows the real signed-in role, not just which
  // dashboard directory this happens to be rendered under).
  useEffect(() => {
    if (!SHEET_ACCESS_ROLES.has(session?.user?.role)) { setSheetUrl(null); return; }
    fetch("/api/sheet-link").then(async (res) => {
      if (res.ok) setSheetUrl((await res.json()).url);
    });
  }, [session?.user?.role]);

  // ── Code rotation: precisely scheduled, not polled ──────────────
  //
  // The server hands over the *next* window's code along with the current
  // one, so the client already knows what to swap to before the rotation
  // happens. A setTimeout fires right at the rotation boundary (from the
  // server's own expiresInMs, not a client guess) and swaps the displayed
  // code instantly - no network round trip, so no visible gap at 0s. A
  // quiet re-fetch right after primes the *next* nextCode and corrects for
  // any small timer drift, and self-schedules the following rotation.

  const fetchCode = useCallback(async (eventId) => {
    const res = await fetch(`/api/events/${eventId}/code`);
    if (!res.ok) return;
    const { code, nextCode, expiresInMs } = await res.json();
    setLiveCodes(prev => ({
      ...prev,
      [eventId]: { code, nextCode, expiresAt: Date.now() + expiresInMs, expiresIn: Math.round(expiresInMs / 1000) },
    }));

    clearTimeout(rotateTimers.current[eventId]);
    rotateTimers.current[eventId] = setTimeout(() => {
      setLiveCodes(prev => {
        const cur = prev[eventId];
        if (!cur) return prev;
        return { ...prev, [eventId]: { ...cur, code: cur.nextCode } };
      });
      fetchCode(eventId);
    }, expiresInMs);
  }, []);

  // Mirrors lib/events.js canManageEvent: the creator or a course lead.
  const canManage = useCallback((event) => {
    const me = session?.user?.netID;
    return !!me && (event.created_by === me || session?.user?.role === "course_lead");
  }, [session?.user?.netID, session?.user?.role]);

  // Mirrors lib/events.js canRunCheckIn: creator, a listed host, or a course lead.
  const canRunCheckIn = useCallback((event) => {
    const me = session?.user?.netID;
    return !!me && (event.created_by === me || (event.hosts || []).includes(me) || session?.user?.role === "course_lead");
  }, [session?.user?.netID, session?.user?.role]);

  useEffect(() => {
    // Only people who can run an event's check-in can read its code.
    const openIds = events.filter(e => e.check_in_open && canRunCheckIn(e)).map(e => e.id);
    const trackedIds = Object.keys(rotateTimers.current);

    // Stop tracking events that closed
    trackedIds.forEach(id => {
      if (!openIds.includes(id)) {
        clearTimeout(rotateTimers.current[id]);
        delete rotateTimers.current[id];
        setLiveCodes(prev => { const n = { ...prev }; delete n[id]; return n; });
      }
    });

    // Start tracking newly opened events - mark as tracked synchronously so
    // a re-render before the fetch resolves can't start it a second time.
    openIds.forEach(id => {
      if (!(id in rotateTimers.current)) {
        rotateTimers.current[id] = null;
        fetchCode(id);
      }
    });
  }, [events, fetchCode, canRunCheckIn]);

  // Cosmetic per-second countdown display only - derived fresh from the
  // authoritative expiresAt each tick (not decremented independently), so
  // it can never drift out of sync with the actual scheduled rotation above.
  useEffect(() => {
    tickRef.current = setInterval(() => {
      setLiveCodes(prev => {
        const next = { ...prev };
        let changed = false;
        Object.keys(next).forEach(id => {
          const remaining = Math.max(Math.round((next[id].expiresAt - Date.now()) / 1000), 0);
          if (next[id].expiresIn !== remaining) {
            next[id] = { ...next[id], expiresIn: remaining };
            changed = true;
          }
        });
        return changed ? next : prev;
      });
    }, 1_000);
    return () => clearInterval(tickRef.current);
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      Object.values(rotateTimers.current).forEach(clearTimeout);
      clearInterval(tickRef.current);
    };
  }, []);

  // Escape closes the enlarged code view
  useEffect(() => {
    if (!enlargedId) return;
    const onKeyDown = (e) => { if (e.key === "Escape") setEnlargedId(null); };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [enlargedId]);

  const checkInUrl = (eventId) =>
    `${typeof window !== "undefined" ? window.location.origin : ""}/checkin?event=${eventId}`;

  // The QR points at /checkin?event=<id> - the one role-agnostic
  // check-in route (see middleware.js's SHARED_PATHS), so it works no
  // matter who scans it. Generated client-side (no third-party QR service)
  // so it never depends on an external service being up during a live event.
  useEffect(() => {
    if (!enlargedId) { setQrDataUrl(null); return; }
    let cancelled = false;
    QRCode.toDataURL(checkInUrl(enlargedId), {
      margin: 1,
      width: 360,
      color: { dark: "#13294b", light: "#ffffff" }, // fixed for scanning, whatever the theme
    })
      .then((dataUrl) => { if (!cancelled) setQrDataUrl(dataUrl); })
      .catch((e) => { console.error("QR code generation failed:", e.message); if (!cancelled) setQrDataUrl(null); });
    return () => { cancelled = true; };
  }, [enlargedId]);

  // ── Actions ────────────────────────────────────────────────────

  const toggleCheckIn = async (eventId, currentlyOpen) => {
    await fetch(`/api/events/${eventId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ check_in_open: !currentlyOpen }),
    });
    await fetchEvents();
  };

  const deleteEvent = (eventId) => {
    const event = events.find((e) => e.id === eventId);
    if (!event) return;
    setEvents((prev) => prev.filter((e) => e.id !== eventId));
    scheduleUndo({
      message: `Deleted "${event.title}" and its check-ins`,
      onExpire: () => fetch(`/api/events/${eventId}`, { method: "DELETE" }),
      onCancel: () => setEvents((prev) => [...prev, event]),
    });
  };

  const viewAttendees = async (eventId) => {
    if (expandedId === eventId) { setExpandedId(null); return; }
    const res = await fetch(`/api/events/${eventId}/checkin`);
    if (res.ok) {
      const data = await res.json();
      setAttendees((prev) => ({ ...prev, [eventId]: data }));
    }
    setExpandedId(eventId);
  };

  const syncSheet = async (eventId) => {
    setSheetSync((prev) => ({ ...prev, [eventId]: "syncing" }));
    const res = await fetch(`/api/events/${eventId}/sync-sheet`, { method: "POST" });
    setSheetSync((prev) => ({ ...prev, [eventId]: res.ok ? "synced" : "failed" }));
    // Refresh so the persistent status below (driven by the event row's own
    // sheet_synced_at/sheet_sync_error) reflects what actually happened,
    // not just this click's transient flash.
    await refreshEvents();
  };

  const addAttendee = async (eventId) => {
    const netId = (addInputs[eventId] || "").trim().toLowerCase();
    if (!netId) return;
    setAddErrors((prev) => ({ ...prev, [eventId]: "" }));
    const res = await fetch(`/api/events/${eventId}/checkin/manual`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ net_id: netId }),
    });
    if (!res.ok) {
      const { error } = await res.json().catch(() => ({}));
      setAddErrors((prev) => ({ ...prev, [eventId]: error || "Failed to add attendee." }));
      return;
    }
    setAddInputs((prev) => ({ ...prev, [eventId]: "" }));
    setAttendees((prev) => ({
      ...prev,
      [eventId]: [...(prev[eventId] || []), { net_id: netId, checked_in_at: new Date().toISOString() }],
    }));
  };

  const removeAttendee = (eventId, netId) => {
    const removed = attendees[eventId]?.find((a) => a.net_id === netId);
    if (!removed) return;
    setAttendees((prev) => ({
      ...prev,
      [eventId]: prev[eventId].filter((a) => a.net_id !== netId),
    }));
    scheduleUndo({
      message: `Removed ${netId} from attendees`,
      onExpire: () => fetch(`/api/events/${eventId}/checkin/manual?net_id=${encodeURIComponent(netId)}`, { method: "DELETE" }),
      onCancel: () => setAttendees((prev) => ({ ...prev, [eventId]: [...prev[eventId], removed] })),
    });
  };

  const handleCreate = async () => {
    setFormError("");
    if (!form.title.trim()) { setFormError("Title is required."); return; }
    if (!form.start_time) { setFormError("Start time is required."); return; }
    if (form.end_time && form.end_time <= form.start_time) { setFormError("End time must be after start time."); return; }
    if (form.audience_type !== "all" && !form.audience_values.length) { setFormError("Choose who this event is for before creating it."); return; }
    setFormLoading(true);
    try {
      const res = await fetch("/api/events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          start_time: datetimeLocalToISO(form.start_time),
          end_time: datetimeLocalToISO(form.end_time),
          audience_values: form.audience_values.map(String),
        }),
      });
      const json = await res.json();
      if (!res.ok) { setFormError(json.error || "Failed to create event."); return; }
      setShowModal(false);
      setForm({ title: "", description: "", location: "", presenter: "", start_time: "", end_time: "", audience_type: "all", audience_values: [], hosts: [] });
      await fetchEvents();
    } catch { setFormError("The event could not be saved. Check your connection and try again."); }
    finally { setFormLoading(false); }
  };

  const saveAudience = async () => {
    setFormLoading(true); setFormError("");
    try {
      const response = await fetch(`/api/events/${audienceEvent.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ audience_type: form.audience_type, audience_values: form.audience_values }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setAudienceEvent(null);
      await fetchEvents();
    } catch (error) { setFormError(error.message || "The audience could not be updated."); }
    finally { setFormLoading(false); }
  };

  const saveHosts = async () => {
    setFormLoading(true); setFormError("");
    try {
      const response = await fetch(`/api/events/${hostsEvent.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ hosts: form.hosts }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setHostsEvent(null);
      await fetchEvents();
    } catch (error) { setFormError(error.message || "The hosts could not be updated."); }
    finally { setFormLoading(false); }
  };

  const myGroup = roster.find((person) => person.net_id === session?.user?.netID)?.group_number ?? null;
  const openCreate = () => {
    const role = session?.user?.role;
    let audience = { audience_type: "all", audience_values: [] };
    if (["course_lead", "head_pm", "lead_web_dev"].includes(role)) {
      audience = { ...STAFF_AUDIENCE, audience_values: [...STAFF_AUDIENCE.audience_values] };
    } else if (role === "pm") {
      audience = { audience_type: "groups", audience_values: myGroup != null ? [String(myGroup)] : [] };
    }
    // Real values, not just what the browser shows: some browsers (Safari)
    // display today's date in an empty date field without submitting it.
    setForm({ title: "", description: "", location: "", presenter: "", hosts: [], ...defaultEventTimes(), ...audience });
    setFormError("");
    setShowModal(true);
  };

  // ── Render ─────────────────────────────────────────────────────

  // Upcoming (check-in still possible) soonest first; past events newest first.
  const upcoming = events.filter((e) => !checkInWindowClosed(e)).sort((a, b) => Date.parse(a.start_time) - Date.parse(b.start_time));
  const past = events.filter((e) => checkInWindowClosed(e)).sort((a, b) => Date.parse(b.start_time) - Date.parse(a.start_time));

  const renderTable = (list) => (
        <div className={styles.tableWrapper}>
          <table className={`${styles.table} ${panelStyles.eventsTable}`}>
            <thead>
              <tr>
                <th>Event</th>
                <th>Date / Time</th>
                <th>Created by</th>
                <th>Check-in</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {list.map(event => (
                <>
                  {/* Main row */}
                  <tr key={event.id}>
                    <td style={{ fontWeight: 500 }}>
                      <div>{event.title}</div>
                      <div style={{ color: "var(--text-muted)", fontSize: "0.75rem", fontWeight: 400, marginTop: "0.2rem" }}>
                        {audienceSummary(event)}
                      </div>
                    </td>
                    <td style={{ color: "var(--text-muted)", fontSize: "0.85rem" }}>
                      {formatLocalDateTime(event.start_time) ?? "-"}
                    </td>
                    <td className={styles.cellMono}>
                      {event.created_by ?? "-"}
                      {event.hosts?.length > 0 && <div style={{ color: "var(--text-muted)", fontSize: "0.75rem", marginTop: "0.2rem" }}>Hosts: {event.hosts.join(", ")}</div>}
                    </td>
                    <td>
                      {event.check_in_open && !checkInWindowClosed(event)
                        ? <span style={{ color: "var(--success)", fontWeight: 600, fontSize: "0.85rem" }}>● Open</span>
                        : <span style={{ color: "var(--text-muted)", fontSize: "0.85rem" }}>{checkInWindowClosed(event) ? "Ended" : "● Closed"}</span>}
                    </td>
                    <td>
                      <div className={styles.cellActions}>
                        {canRunCheckIn(event) && !checkInWindowClosed(event) && <button
                          className={`${styles.btnSmall} ${event.check_in_open ? styles.btnDanger : styles.btnComplete}`}
                          onClick={() => toggleCheckIn(event.id, event.check_in_open)}
                        >
                          {event.check_in_open ? "Close check-in" : "Open check-in"}
                        </button>}
                        {canRunCheckIn(event) && <button
                          className={styles.btnSmall}
                          style={{ background: expandedId === event.id ? "var(--band)" : "var(--surface)", color: "var(--text)", border: "1px solid var(--line-strong)" }}
                          onClick={() => viewAttendees(event.id)}
                        >
                          Attendees
                        </button>}
                        {canManage(event) && <button className={styles.btnSmall} disabled={rosterLoading} onClick={() => { setAudienceEvent(event); setForm({ ...event, audience_type: event.audience_type || "all", audience_values: (event.audience_values || []).map(String) }); setFormError(""); }}>Edit audience</button>}
                        {canManage(event) && <button className={styles.btnSmall} disabled={rosterLoading} onClick={() => { setHostsEvent(event); setForm({ ...event, hosts: [...(event.hosts || [])] }); setFormError(""); }}>Hosts</button>}
                        {canManage(event) && <button className={styles.btnDanger} onClick={() => deleteEvent(event.id)}>
                          Delete
                        </button>}
                      </div>
                    </td>
                  </tr>

                  {/* Live code row - shown when check-in is open */}
                  {event.check_in_open && liveCodes[event.id] && (
                    <tr key={`${event.id}-code`}>
                      <td colSpan={5} style={{ padding: 0 }}>
                        <div className={panelStyles.codeRow}>
                          <div className={panelStyles.codeBlock}>
                            <span className={panelStyles.codeLabel}>Check-in Code</span>
                            <div className={panelStyles.codeDigitsRow}>
                              <span className={panelStyles.codeDigits}>
                                {liveCodes[event.id].code}
                              </span>
                              <button
                                className={panelStyles.enlargeBtn}
                                onClick={() => setEnlargedId(event.id)}
                                aria-label="Enlarge check-in code"
                                title="Enlarge for projecting"
                              >
                                <MagnifyingGlassIcon size={18} weight="bold" />
                              </button>
                            </div>
                          </div>
                          <div className={panelStyles.timerBlock}>
                            <span className={panelStyles.codeLabel}>Rotates in</span>
                            <span
                              className={panelStyles.timerDigits}
                              style={{ color: liveCodes[event.id].expiresIn <= 5 ? "var(--danger)" : "var(--text)" }}
                            >
                              {liveCodes[event.id].expiresIn}s
                            </span>
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}

                  {/* Attendees row */}
                  {expandedId === event.id && (
                    <tr key={`${event.id}-att`}>
                      <td colSpan={5} style={{ padding: 0 }}>
                        <div className={panelStyles.attendeeRow}>
                          <div className={panelStyles.attendeeHeader}>
                            <span>
                              {attendees[event.id]?.length ?? 0} attendee{attendees[event.id]?.length !== 1 ? "s" : ""}
                            </span>
                            <div style={{ display: "flex", alignItems: "center", gap: "0.6rem" }}>
                              {/* Persistent, DB-backed status - reflects the real
                                  outcome of the last sync attempt (manual or
                                  automatic), not just this session's own clicks. */}
                              {event.sheet_sync_error ? (
                                <span style={{ color: "var(--danger)", fontSize: "0.78rem" }} title={event.sheet_sync_error}>
                                  ⚠ Sync failed
                                </span>
                              ) : event.sheet_synced_at ? (
                                <span style={{ color: "var(--text-muted)", fontSize: "0.78rem" }}>
                                  Synced {timeAgo(event.sheet_synced_at)}
                                </span>
                              ) : null}
                              <button
                                className={styles.btnSecondary}
                                style={{ padding: "0.2rem 0.6rem", fontSize: "0.8rem" }}
                                onClick={() => syncSheet(event.id)}
                                disabled={sheetSync[event.id] === "syncing"}
                              >
                                {sheetSync[event.id] === "syncing" ? "Syncing…" : "Sync to Sheet"}
                              </button>
                              <button
                                className={styles.btnSecondary}
                                style={{ padding: "0.2rem 0.6rem", fontSize: "0.8rem" }}
                                onClick={() => setExpandedId(null)}
                              >
                                Close
                              </button>
                            </div>
                          </div>
                          {!attendees[event.id]?.length ? (
                            <p className={panelStyles.attendeeEmpty}>No check-ins yet.</p>
                          ) : (
                            <div className={panelStyles.attendeeChips}>
                              {attendees[event.id].map(a => (
                                <span key={a.net_id} className={panelStyles.chip}>
                                  {a.net_id}
                                  <button
                                    className={panelStyles.chipRemove}
                                    onClick={() => removeAttendee(event.id, a.net_id)}
                                    aria-label={`Remove ${a.net_id}`}
                                    title="Remove attendee"
                                  >
                                    <X size={10} weight="bold" />
                                  </button>
                                </span>
                              ))}
                            </div>
                          )}
                          <form
                            className={panelStyles.addAttendeeRow}
                            onSubmit={(e) => { e.preventDefault(); addAttendee(event.id); }}
                          >
                            <input
                              className={styles.searchBar}
                              style={{ flex: "0 1 220px" }}
                              list={`roster-${event.id}`}
                              placeholder="NetID to add…"
                              maxLength={CHECKIN_NETID_MAX}
                              value={addInputs[event.id] || ""}
                              onChange={(e) => setAddInputs((prev) => ({ ...prev, [event.id]: e.target.value }))}
                            />
                            <datalist id={`roster-${event.id}`}>
                              {roster.map((p) => (
                                <option key={p.net_id} value={p.net_id}>{p.name}</option>
                              ))}
                            </datalist>
                            <button
                              type="submit"
                              className={styles.btnSecondary}
                              style={{ padding: "0.2rem 0.6rem", fontSize: "0.8rem" }}
                              disabled={!addInputs[event.id]?.trim()}
                            >
                              Add
                            </button>
                          </form>
                          {addErrors[event.id] && (
                            <p className={panelStyles.addAttendeeError}>{addErrors[event.id]}</p>
                          )}
                        </div>
                      </td>
                    </tr>
                  )}
                </>
              ))}
            </tbody>
          </table>
        </div>
  );


  return (
    <div>
      {/* Toolbar */}
      <div className={styles.toolbar}>
        <span style={{ color: "var(--text)", fontWeight: 600 }}>
          Events ({events.length})
        </span>
        <div style={{ display: "flex", gap: "0.6rem" }}>
          {sheetUrl && (
            <a
              href={sheetUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={styles.btnSecondary}
              style={{ display: "inline-flex", alignItems: "center", gap: "0.4rem", textDecoration: "none" }}
            >
              <ArrowSquareOutIcon size={16} weight="bold" />
              Attendance sheet
            </a>
          )}
          <button data-tour="event-new" className={styles.btnPrimary} disabled={rosterLoading || !session} onClick={openCreate}>
            New event
          </button>
        </div>
      </div>

      <p style={{ color: "var(--text-muted)", fontSize: ".85rem", marginBottom: "1rem" }}>{["lead_web_dev", "course_lead"].includes(session?.user?.role) ? "All course events. The creator and course leads can edit an event; its hosts can also run check-in." : "Events you created, host, or joined. To join an event yourself, use Check in in the top bar."}</p>
      {/* Event list */}
      {loading ? (
        <div className={styles.loading}>Loading events…</div>
      ) : events.length === 0 ? (
        <div className={styles.emptyState}>

          No events yet. Create one to get started.
        </div>
      ) : (
        <>
          {upcoming.length ? renderTable(upcoming) : <div className={styles.emptyStateCompact}>No upcoming events. Past events are below.</div>}
          {past.length > 0 && (
            <details className={panelStyles.past}>
              <summary>Past events ({past.length})</summary>
              {renderTable(past)}
            </details>
          )}
        </>
      )}

      {/* Create event modal */}
      {showModal && (
        <div className={styles.overlay} onClick={() => setShowModal(false)}>
          <div className={styles.modal} onClick={e => e.stopPropagation()}>
            <h2>New event</h2>
            {formError && <div className={styles.alertError}>{formError}</div>}
            <div className={styles.formGroup}>
              <label>Title <span className={styles.required}>*</span></label>
              <input
                required
                maxLength={EVENT_TEXT_MAX}
                value={form.title}
                onChange={e => setForm({ ...form, title: e.target.value })}
                placeholder="e.g. Week 5 Guest Lecture"
              />
            </div>
            <div className={styles.formGroup}>
              <label>Description</label>
              <textarea
                rows={2}
                value={form.description}
                onChange={e => setForm({ ...form, description: e.target.value })}
                placeholder="Optional details…"
              />
            </div>
            <div className={styles.formGroup}>
              <label>Presenter</label>
              <input
                maxLength={EVENT_TEXT_MAX}
                value={form.presenter}
                onChange={e => setForm({ ...form, presenter: e.target.value })}
                placeholder="Speaker name (optional)"
              />
            </div>
            <div className={styles.formGroup}>
              <label>Location</label>
              <input
                maxLength={EVENT_TEXT_MAX}
                value={form.location}
                onChange={e => setForm({ ...form, location: e.target.value })}
                placeholder="e.g. Siebel 1404"
              />
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "0.75rem" }}>
              <div className={styles.formGroup} style={{ flex: "1 1 160px" }}>
                <label htmlFor="event-start-time">Start Time <span className={styles.required}>*</span></label>
                <input
                  id="event-start-time"
                  required
                  type="datetime-local"
                  value={form.start_time}
                  onChange={e => setForm({ ...form, start_time: e.target.value })}
                />
              </div>
              <div className={styles.formGroup} style={{ flex: "1 1 160px" }}>
                <label htmlFor="event-end-time">End Time <span style={{ color: "var(--text-muted)", fontWeight: 400 }}>(optional)</span></label>
                <input
                  id="event-end-time"
                  type="datetime-local"
                  value={form.end_time}
                  onChange={e => setForm({ ...form, end_time: e.target.value })}
                />
              </div>
            </div>
            <EventAudiencePicker value={form} roster={roster} groupNumber={myGroup} onChange={(audience) => setForm((previous) => ({ ...previous, ...audience }))} />
            <div style={{ marginTop: "1rem" }}>
              <EventHostsPicker value={form.hosts} roster={roster} creator={session?.user?.netID} onChange={(hosts) => setForm((previous) => ({ ...previous, hosts }))} />
            </div>
            <div className={styles.modalActions}>
              <button className={styles.btnSecondary} onClick={() => setShowModal(false)}>Cancel</button>
              <button className={styles.btnPrimary} onClick={handleCreate} disabled={formLoading || (form.audience_type !== "all" && !form.audience_values.length)}>
                {formLoading ? "Creating…" : "Create event"}
              </button>
            </div>
          </div>
        </div>
      )}

      {audienceEvent && <div className={styles.overlay}><div className={styles.modal} role="dialog" aria-modal="true" aria-labelledby="edit-audience-title">
        <h2 id="edit-audience-title">Audience for {audienceEvent.title}</h2>
        <EventAudiencePicker value={form} roster={roster} groupNumber={myGroup} onChange={(audience) => setForm((previous) => ({ ...previous, ...audience }))} />
        <p style={{ color: "var(--text-muted)", marginTop: "1rem", fontSize: ".85rem" }}>Changes apply to future check-ins. Existing attendance records are kept.</p>
        {formError && <p role="alert" className={styles.alertError}>{formError}</p>}
        <div className={styles.modalActions}><button className={styles.btnSecondary} onClick={() => setAudienceEvent(null)}>Cancel</button><button className={styles.btnPrimary} onClick={saveAudience} disabled={formLoading || (form.audience_type !== "all" && !form.audience_values.length)}>{formLoading ? "Saving…" : "Save audience"}</button></div>
      </div></div>}

      {hostsEvent && <div className={styles.overlay}><div className={styles.modal} role="dialog" aria-modal="true" aria-labelledby="edit-hosts-title">
        <h2 id="edit-hosts-title">Hosts for {hostsEvent.title}</h2>
        <EventHostsPicker value={form.hosts} roster={roster} creator={hostsEvent.created_by} onChange={(hosts) => setForm((previous) => ({ ...previous, hosts }))} />
        {formError && <p role="alert" className={styles.alertError}>{formError}</p>}
        <div className={styles.modalActions}><button className={styles.btnSecondary} onClick={() => setHostsEvent(null)}>Cancel</button><button className={styles.btnPrimary} onClick={saveHosts} disabled={formLoading}>{formLoading ? "Saving…" : "Save hosts"}</button></div>
      </div></div>}

      {/* Enlarged check-in code, for projecting - closes itself if check-in
          closes (liveCodes entry disappears) or the event is deleted. */}
      {enlargedId && liveCodes[enlargedId] && (
        <div className={panelStyles.enlargeOverlay} onClick={() => setEnlargedId(null)}>
          <button
            className={panelStyles.enlargeCloseBtn}
            onClick={(e) => { e.stopPropagation(); setEnlargedId(null); }}
            aria-label="Close enlarged code"
          >
            <X size={28} weight="bold" />
          </button>
          <div className={panelStyles.enlargeContent} onClick={(e) => e.stopPropagation()}>
            <div className={panelStyles.enlargeEventTitle}>
              {events.find((e) => e.id === enlargedId)?.title}
            </div>
            <div className={panelStyles.enlargeLabel}>Check-in Code</div>
            <div className={panelStyles.enlargeDigits}>{liveCodes[enlargedId].code}</div>
            <div
              className={panelStyles.enlargeTimer}
              style={{ color: liveCodes[enlargedId].expiresIn <= 5 ? "var(--danger)" : "var(--text-muted)" }}
            >
              Rotates in {liveCodes[enlargedId].expiresIn}s
            </div>

            <div className={panelStyles.enlargeDivider} />

            <div className={panelStyles.qrSection}>
              <span className={panelStyles.qrLabel}>Scan to open check-in, then enter the code</span>
              <div className={panelStyles.qrCard}>
                {qrDataUrl && (
                  <img className={panelStyles.qrImage} src={qrDataUrl} alt="QR code to the check-in link for this event" />
                )}
              </div>
              <a
                href={checkInUrl(enlargedId)}
                className={panelStyles.qrUrl}
                onClick={(e) => e.stopPropagation()}
              >
                {checkInUrl(enlargedId)}
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
