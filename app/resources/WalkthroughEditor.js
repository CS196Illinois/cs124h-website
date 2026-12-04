"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Markdown from "../../components/Markdown";
import YouTubeEmbed from "../../components/YouTubeEmbed";
import { RESOURCE_TOPICS } from "../../lib/resourceTopics";
import { BODY_MAX, SUMMARY_MAX, TITLE_MAX, validateWalkthrough, youtubeId } from "../../lib/walkthroughs";
import styles from "./Walkthrough.module.css";

// A starting outline so walkthroughs read alike. Authors can delete any of it.
const OUTLINE = `## What you'll build

One or two sentences, and a screenshot if it helps.

## Before you start

- What to install or sign up for
- What students should already know

## Steps

### 1. First step

Explain what to do and why. Put commands and code in code blocks:

\`\`\`bash
npm install @supabase/supabase-js
\`\`\`

### 2. Next step

## Check that it works

How to tell it worked.

## Common problems

- **The error message** — what causes it and how to fix it.
`;

/**
 * Write or edit a walkthrough. `initial` is the saved walkthrough (editing)
 * or null (new). Reviewers publish directly; other authors submit for review.
 */
export default function WalkthroughEditor({ initial, reviewer }) {
  const router = useRouter();
  const [form, setForm] = useState({
    title: initial?.title ?? "",
    topic: initial?.topic ?? "",
    summary: initial?.summary ?? "",
    video_url: initial?.video_url ?? "",
    body: initial?.body ?? OUTLINE,
  });
  const [tab, setTab] = useState("write");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const published = initial?.status === "published";
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const save = async (action) => {
    const { error: invalid } = validateWalkthrough(form);
    if (invalid) return setError(invalid);
    setBusy(true);
    setError("");
    const res = await fetch(initial ? `/api/walkthroughs/${initial.id}` : "/api/walkthroughs", {
      method: initial ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...form, action }),
    }).catch(() => null);
    const body = await res?.json().catch(() => null);
    setBusy(false);
    if (!res?.ok) return setError(body?.error || "That didn't save. Try again.");
    router.push(`/resources/${body.slug}`);
    router.refresh();
  };

  const remove = async () => {
    if (!window.confirm(`Delete "${initial.title}"? This can't be undone.`)) return;
    setBusy(true);
    const res = await fetch(`/api/walkthroughs/${initial.id}`, { method: "DELETE" }).catch(() => null);
    setBusy(false);
    if (!res?.ok) return setError("It couldn't be deleted. Try again.");
    router.push("/resources");
    router.refresh();
  };

  const canDelete = initial && (reviewer || !published);
  const videoOk = !form.video_url.trim() || youtubeId(form.video_url);

  return (
    <form className={styles.editor} onSubmit={(e) => { e.preventDefault(); save("save"); }} noValidate>
      <label className={styles.field}>
        <span>Title</span>
        <input value={form.title} onChange={set("title")} maxLength={TITLE_MAX} placeholder="e.g. Set up Supabase for your project" required />
      </label>

      <div className={styles.row}>
        <label className={styles.field}>
          <span>Topic</span>
          <select value={form.topic} onChange={set("topic")} required>
            <option value="" disabled>Choose a topic</option>
            {RESOURCE_TOPICS.map((t) => <option key={t.id} value={t.id}>{t.label}{t.hint && ` (${t.hint})`}</option>)}
          </select>
        </label>
        <label className={styles.field}>
          <span>YouTube video <em>(optional)</em></span>
          <input value={form.video_url} onChange={set("video_url")} placeholder="https://youtu.be/…" inputMode="url" aria-invalid={!videoOk} />
          {!videoOk && <small className={styles.error}>Use a YouTube link.</small>}
        </label>
      </div>

      <label className={styles.field}>
        <span>Summary <em>(shown on Resources)</em></span>
        <textarea rows={2} value={form.summary} onChange={set("summary")} maxLength={SUMMARY_MAX} placeholder="What students will be able to do after reading this." />
      </label>

      <div className={styles.field}>
        <div className={styles.tabs} role="tablist" aria-label="Walkthrough">
          <button type="button" role="tab" aria-selected={tab === "write"} onClick={() => setTab("write")}>Write</button>
          <button type="button" role="tab" aria-selected={tab === "preview"} onClick={() => setTab("preview")}>Preview</button>
          <a href="https://www.markdownguide.org/basic-syntax/" target="_blank" rel="noopener noreferrer">Markdown help</a>
        </div>
        {tab === "write" ? (
          <textarea
            className={styles.body}
            aria-label="Walkthrough text (Markdown)"
            value={form.body}
            onChange={set("body")}
            maxLength={BODY_MAX}
            spellCheck
          />
        ) : (
          <div className={styles.preview}>
            {form.video_url && videoOk && <div className={styles.video}><YouTubeEmbed url={form.video_url} title={form.title} /></div>}
            {form.body.trim() ? <Markdown>{form.body}</Markdown> : <p className={styles.muted}>Nothing written yet.</p>}
          </div>
        )}
      </div>

      {error && <p className={styles.error} role="alert">{error}</p>}

      <div className={styles.actions}>
        {published ? (
          <button type="submit" className="btn btnPrimary" disabled={busy}>Save changes</button>
        ) : reviewer ? (
          <>
            <button type="button" className="btn btnPrimary" disabled={busy} onClick={() => save("publish")}>Publish</button>
            <button type="submit" className="btn" disabled={busy}>Save draft</button>
          </>
        ) : (
          <>
            <button type="button" className="btn btnPrimary" disabled={busy} onClick={() => save("submit")}>Submit for review</button>
            <button type="submit" className="btn" disabled={busy}>Save draft</button>
          </>
        )}
        {canDelete && <button type="button" className={`btn ${styles.danger}`} disabled={busy} onClick={remove}>Delete</button>}
      </div>
      <p className={styles.muted}>
        {published
          ? "This walkthrough is public; saved changes show up right away."
          : reviewer
            ? "Publishing makes it public on Resources."
            : "A draft is visible to you, your group, and course leads and head PMs. Submitting asks a course lead or head PM to publish it."}
      </p>
    </form>
  );
}
