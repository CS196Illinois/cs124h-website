"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import styles from "./Walkthrough.module.css";

/** Course leads and head PMs: publish, send back with a note, or unpublish. */
export default function ReviewActions({ id, status }) {
  const router = useRouter();
  const [note, setNote] = useState("");
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const decide = async (decision) => {
    setBusy(true);
    setError("");
    const res = await fetch(`/api/walkthroughs/${id}/review`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ decision, note }),
    }).catch(() => null);
    setBusy(false);
    if (!res?.ok) {
      const body = await res?.json().catch(() => null);
      return setError(body?.error || "That didn't save. Try again.");
    }
    setAsking(false);
    setNote("");
    router.refresh();
  };

  return (
    <div className={styles.review} aria-label="Review">
      {status === "published" ? (
        <button type="button" className="btn" disabled={busy} onClick={() => decide("unpublish")}>Unpublish</button>
      ) : (
        <>
          <button type="button" className="btn btnPrimary" disabled={busy} onClick={() => decide("publish")}>Publish</button>
          {!asking && <button type="button" className="btn" disabled={busy} onClick={() => setAsking(true)}>Request changes</button>}
        </>
      )}
      {asking && (
        <form className={styles.changes} onSubmit={(e) => { e.preventDefault(); decide("changes"); }}>
          <label htmlFor="review-note">What should the author change?</label>
          <textarea id="review-note" rows={3} value={note} onChange={(e) => setNote(e.target.value)} autoFocus />
          <div>
            <button type="submit" className="btn btnPrimary" disabled={busy || !note.trim()}>Send to the author</button>
            <button type="button" className="btn" onClick={() => setAsking(false)}>Cancel</button>
          </div>
        </form>
      )}
      {error && <p className={styles.error} role="alert">{error}</p>}
    </div>
  );
}
