"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { WALKTHROUGH_AUTHOR_ROLES, WALKTHROUGH_REVIEW_ROLES } from "../../lib/walkthroughs";
import styles from "./Resources.module.css";

function statusOf(w) {
  if (w.status === "published") return { label: "Published", tone: "done" };
  if (w.status === "submitted") return { label: "Waiting for review", tone: "wait" };
  if (w.review_note) return { label: "Changes requested", tone: "todo" };
  return { label: "Draft", tone: "muted" };
}

/** PMs, head PMs, and course leads: their own walkthroughs and, for reviewers, the review queue. */
export default function StaffWalkthroughs() {
  const { data: session } = useSession();
  const role = session?.user?.role;
  const author = WALKTHROUGH_AUTHOR_ROLES.includes(role);
  const reviewer = WALKTHROUGH_REVIEW_ROLES.includes(role);
  const [mine, setMine] = useState(null);
  const [queue, setQueue] = useState([]);

  useEffect(() => {
    if (!author) return;
    let live = true;
    (async () => {
      const [mineRes, queueRes] = await Promise.all([
        fetch("/api/walkthroughs?view=mine").catch(() => null),
        reviewer ? fetch("/api/walkthroughs?view=review").catch(() => null) : null,
      ]);
      if (!live) return;
      setMine(mineRes?.ok ? await mineRes.json() : []);
      if (queueRes?.ok) setQueue(await queueRes.json());
    })();
    return () => { live = false; };
  }, [author, reviewer]);

  if (!author) return null;
  return (
    <section className={styles.staffBox} aria-labelledby="staff-walkthroughs-heading" data-tour="walkthroughs">
      <div className={styles.staffHead}>
        <div>
          <h2 id="staff-walkthroughs-heading">Your walkthroughs</h2>
          <p>Write a step-by-step guide that helps with your group&apos;s project, like setting up Supabase or calling an API. {reviewer ? "Yours publish right away." : "A course lead or head PM reviews it before it goes public; your group can open the draft link right away."}</p>
        </div>
        <Link href="/resources/write" className="btn btnPrimary">Write a walkthrough</Link>
      </div>

      {reviewer && queue.length > 0 && (
        <>
          <h3>Waiting for your review ({queue.length})</h3>
          <ul className={styles.staffList}>
            {queue.map((w) => (
              <li key={w.id}>
                <Link href={`/resources/${w.slug}`}>{w.title}</Link>
                <span className={styles.itemMeta}>by {w.author}</span>
              </li>
            ))}
          </ul>
        </>
      )}

      {mine === null ? (
        <p className={styles.empty}>Loading…</p>
      ) : mine.length ? (
        <ul className={styles.staffList}>
          {mine.map((w) => {
            const status = statusOf(w);
            return (
              <li key={w.id}>
                <Link href={`/resources/${w.slug}`}>{w.title}</Link>
                <span className={styles.status} data-tone={status.tone}>{status.label}</span>
                {w.review_note && w.status === "draft" && <span className={styles.note}>“{w.review_note}”</span>}
                <Link href={`/resources/${w.slug}/edit`} className={styles.editLink}>Edit</Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className={styles.empty}>You haven&apos;t written any yet.</p>
      )}
    </section>
  );
}
