"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { useSession } from "next-auth/react";
import styles from "../dashboard.module.css";
import { downloadCsv } from "../../../lib/csvExport";
import { formatLocalDateTime } from "../../../lib/dateFormat";
import { FINAL_GRADES, FINAL_GRADE_LABELS, U_PERCENT_MAX, parseUPercent } from "../../../lib/finalGrades";

function GradeToggle({ student, saving, pendingU, onChange }) {
  return (
    <div className={styles.gradeToggle} role="group" aria-label={`Final grade for ${student.name || student.net_id}`}>
      {FINAL_GRADES.map((g) => (
        <button
          key={g}
          type="button"
          data-grade={g}
          aria-pressed={student.grade === g}
          data-pending={g === "U" && pendingU ? "true" : undefined}
          aria-label={FINAL_GRADE_LABELS[g]}
          title={student.grade === g ? `${FINAL_GRADE_LABELS[g]} (click again to clear)` : FINAL_GRADE_LABELS[g]}
          disabled={saving}
          onClick={() => onChange(student, g)}
        >
          {g}
        </button>
      ))}
    </div>
  );
}

/** A U needs the student's percent grade; this asks for it inline before saving. */
function PercentForm({ student, value, onChange, onSave, onCancel }) {
  return (
    <form
      className={styles.percentForm}
      noValidate
      onSubmit={(e) => { e.preventDefault(); onSave(); }}
      onKeyDown={(e) => { if (e.key === "Escape") onCancel(); }}
    >
      <label className={styles.percentLabel}>
        <input
          className={styles.percentInput}
          type="number"
          inputMode="decimal"
          min="0"
          max={U_PERCENT_MAX - 0.01}
          step="0.01"
          placeholder="e.g. 55"
          aria-label={`Percent grade for ${student.name || student.net_id} (under ${U_PERCENT_MAX})`}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoFocus
        />
        <span aria-hidden="true">%</span>
      </label>
      <button type="submit" className={styles.btnSmall}>Save U</button>
      <button type="button" className={styles.btnSmall} onClick={onCancel}>Cancel</button>
    </form>
  );
}

/**
 * Final S/U grades. `scope="group"` is a PM's own group; `scope="all"` is
 * every student, with group filters and a CSV export, for course leads and
 * head PMs. S saves on click; U first asks for the student's percent grade
 * (under 70), then saves.
 */
export default function FinalGrades({ scope }) {
  const { status } = useSession();
  const courseWide = scope === "all";
  const query = courseWide ? "" : "?view=pm";
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState({});
  const [rowErrors, setRowErrors] = useState({});
  // NetID -> the percent being typed for a U that isn't saved yet.
  const [percentDrafts, setPercentDrafts] = useState({});
  const [group, setGroup] = useState("all");
  const [missingOnly, setMissingOnly] = useState(false);
  const [search, setSearch] = useState("");

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/final-grades${query}`);
      if (!res.ok) throw new Error();
      setData(await res.json());
    } catch {
      setError("We couldn't load final grades. Please try again.");
    } finally {
      setLoading(false);
    }
  }, [query]);

  useEffect(() => {
    if (status === "authenticated") fetchData();
  }, [status, fetchData]);

  // Leaving mid-save would cancel the request and silently drop the grade.
  const anySaving = Object.values(saving).some(Boolean);
  useEffect(() => {
    if (!anySaving) return;
    const warn = (e) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [anySaving]);

  const patchStudent = (netID, fields) => setData((prev) => ({
    ...prev,
    students: prev.students.map((s) => (s.net_id === netID ? { ...s, ...fields } : s)),
  }));

  const setDraft = (netID, value) => setPercentDrafts((p) => {
    const next = { ...p };
    if (value === undefined) delete next[netID]; else next[netID] = value;
    return next;
  });
  const setRowError = (netID, message) => setRowErrors((p) => ({ ...p, [netID]: message }));

  // Clicking the saved grade clears it; S saves; U asks for a percent first.
  const chooseGrade = (student, g) => {
    setRowError(student.net_id, null);
    if (student.grade === g) { setDraft(student.net_id, undefined); saveGrade(student, null); return; }
    if (g === "U") { setDraft(student.net_id, percentDrafts[student.net_id] ?? ""); return; }
    setDraft(student.net_id, undefined);
    saveGrade(student, g);
  };

  const savePercent = (student) => {
    const parsed = parseUPercent(percentDrafts[student.net_id] ?? "");
    if (parsed.error) { setRowError(student.net_id, parsed.error); return; }
    setDraft(student.net_id, undefined);
    saveGrade(student, "U", parsed.value);
  };

  const saveGrade = async (student, grade, percent = null) => {
    const before = { grade: student.grade, percent: student.percent, updated_by: student.updated_by, updated_at: student.updated_at };
    patchStudent(student.net_id, { grade, percent });
    setSaving((p) => ({ ...p, [student.net_id]: true }));
    setRowErrors((p) => ({ ...p, [student.net_id]: null }));
    try {
      const res = await fetch(`/api/final-grades${query}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ net_id: student.net_id, grade, percent }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Not saved. Try again.");
      patchStudent(student.net_id, { grade: json.grade, percent: json.percent ?? null, updated_by: json.updated_by, updated_at: json.updated_at });
    } catch (err) {
      patchStudent(student.net_id, before);
      setRowErrors((p) => ({ ...p, [student.net_id]: err.message || "Not saved. Try again." }));
    } finally {
      setSaving((p) => ({ ...p, [student.net_id]: false }));
    }
  };

  const students = useMemo(() => data?.students ?? [], [data]);
  const groups = useMemo(() => {
    const byGroup = new Map();
    for (const s of students) {
      const key = s.group_number ?? "none";
      const entry = byGroup.get(key) ?? { key, total: 0, entered: 0 };
      entry.total += 1;
      if (s.grade) entry.entered += 1;
      byGroup.set(key, entry);
    }
    return [...byGroup.values()].sort((a, b) => (a.key === "none") - (b.key === "none") || a.key - b.key);
  }, [students]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students.filter((s) => (group === "all" || String(s.group_number ?? "none") === group)
      && (!missingOnly || !s.grade)
      && (!q || (s.name || "").toLowerCase().includes(q) || s.net_id.toLowerCase().includes(q)));
  }, [students, group, missingOnly, search]);

  const entered = students.filter((s) => s.grade).length;
  const counts = { S: students.filter((s) => s.grade === "S").length, U: students.filter((s) => s.grade === "U").length };

  const exportCsv = () => {
    const slug = (data?.term || "term").toLowerCase().replace(/\s+/g, "-");
    downloadCsv(`final-grades-${slug}.csv`, [
      { key: "group_number", label: "Group" },
      { key: "name", label: "Name" },
      { key: "net_id", label: "NetID" },
      { key: "grade", label: "Final Grade" },
      { key: "percent", label: "Percent (U only)" },
      { key: "updated_by", label: "Entered By" },
      { key: "updated_at", label: "Entered At", value: (r) => (r.updated_at ? formatLocalDateTime(r.updated_at) : "") },
    ], students);
  };

  const subtitle = loading ? "Loading final grades…"
    : error ? "Final grades unavailable"
    : !courseWide && data?.groupNumber == null ? `${data?.term ?? ""}`
    : `${courseWide ? "" : `Group ${data.groupNumber} · `}${data.term} · ${entered} of ${students.length} entered`;

  return (
    <div className={styles.container}>
      <div className={styles.header}>
        <h1>Final Grades</h1>
        <p>{subtitle}</p>
      </div>

      {error ? (
        <div className={styles.alertError} role="alert">
          <p>{error}</p>
          <button className={styles.btnSecondary} onClick={fetchData}>Retry</button>
        </div>
      ) : loading ? (
        <div className={styles.panel}><div className={styles.loading}>Loading final grades…</div></div>
      ) : !courseWide && data.groupNumber == null ? (
        <div className={styles.panel}><div className={styles.emptyState}>You are not assigned to a group yet.</div></div>
      ) : students.length === 0 ? (
        <div className={styles.panel}><div className={styles.emptyState}>No students {courseWide ? "on the roster" : "in your group"} yet.</div></div>
      ) : (
        <>
          {courseWide && (
            <div className={styles.statsGrid}>
              <div className={styles.statCard}><div className={styles.statNumber}>{entered}/{students.length}</div><div className={styles.statLabel}>Entered</div></div>
              <div className={styles.statCard}><div className={styles.statNumber}>{counts.S}</div><div className={styles.statLabel}>Satisfactory</div></div>
              <div className={styles.statCard}><div className={styles.statNumber}>{counts.U}</div><div className={styles.statLabel}>Unsatisfactory</div></div>
              <div className={styles.statCard}><div className={styles.statNumber}>{students.length - entered}</div><div className={styles.statLabel}>Not entered</div></div>
            </div>
          )}

          <div className={styles.panel}>
            <p className={styles.gradebookHint} style={{ marginTop: 0 }}>
              Choose <strong>S</strong> (Satisfactory) or <strong>U</strong> (Unsatisfactory) for each student. S saves as soon as you click. A U also needs the student&rsquo;s percent grade, under {U_PERCENT_MAX}%. Click the selected grade again to clear it.
            </p>

            <div className={styles.toolbar}>
              <div className={styles.toolbarLeft}>
                {courseWide && (
                  <select className={`${styles.roleSelect} ${styles.groupFilter}`} aria-label="Group" value={group} onChange={(e) => setGroup(e.target.value)}>
                    <option value="all">All groups</option>
                    {groups.map((g) => (
                      <option key={g.key} value={String(g.key)}>
                        {g.key === "none" ? "No group" : `Group ${g.key}`} · {g.entered}/{g.total}
                      </option>
                    ))}
                  </select>
                )}
                <div className={styles.filterChips}>
                  <button type="button" className={`${styles.chip} ${!missingOnly ? styles.activeChip : ""}`} aria-pressed={!missingOnly} onClick={() => setMissingOnly(false)}>All</button>
                  <button type="button" className={`${styles.chip} ${missingOnly ? styles.activeChip : ""}`} aria-pressed={missingOnly} onClick={() => setMissingOnly(true)}>
                    Not entered ({(group === "all" ? students : students.filter((s) => String(s.group_number ?? "none") === group)).filter((s) => !s.grade).length})
                  </button>
                </div>
                {courseWide && (
                  <input className={styles.searchBar} type="search" placeholder="Search name or NetID" aria-label="Search students" value={search} onChange={(e) => setSearch(e.target.value)} />
                )}
              </div>
              {courseWide && <button className={styles.btnSecondary} onClick={exportCsv}>Export CSV</button>}
            </div>

            {visible.length === 0 ? (
              <div className={styles.emptyStateCompact}>{missingOnly ? "Every student here has a final grade." : "No students match."}</div>
            ) : (
              <div className={styles.tableWrapper}>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      {courseWide && <th>Group</th>}
                      <th>Name</th>
                      <th>NetID</th>
                      <th>Final grade</th>
                      {courseWide && <th>Entered by</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map((s) => (
                      <tr key={s.net_id}>
                        {courseWide && <td>{s.group_number ?? <span className={styles.muted}>—</span>}</td>}
                        <td>{s.name || <span className={styles.muted}>—</span>}</td>
                        <td className={styles.cellMono} style={{ whiteSpace: "nowrap" }}>{s.net_id}</td>
                        <td>
                          <div className={styles.gradeCell}>
                            <GradeToggle student={s} saving={!!saving[s.net_id]} pendingU={percentDrafts[s.net_id] !== undefined} onChange={chooseGrade} />
                            {percentDrafts[s.net_id] !== undefined ? (
                              <PercentForm
                                student={s}
                                value={percentDrafts[s.net_id]}
                                onChange={(v) => { setDraft(s.net_id, v); setRowError(s.net_id, null); }}
                                onSave={() => savePercent(s)}
                                onCancel={() => { setDraft(s.net_id, undefined); setRowError(s.net_id, null); }}
                              />
                            ) : s.grade === "U" && s.percent != null && !saving[s.net_id] ? (
                              <button type="button" className={styles.percentValue} title="Change percent" aria-label={`Percent ${s.percent}%, change`} onClick={() => setDraft(s.net_id, String(s.percent))}>
                                {s.percent}%
                              </button>
                            ) : null}
                            {saving[s.net_id] ? <span className={styles.muted}>Saving…</span>
                              : rowErrors[s.net_id] ? <span className={styles.gradeError} role="alert">{rowErrors[s.net_id]}</span>
                              : null}
                          </div>
                        </td>
                        {courseWide && (
                          <td className={styles.muted}>
                            {s.updated_by ? <span title={formatLocalDateTime(s.updated_at)}>{s.updated_by}</span> : "—"}
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
