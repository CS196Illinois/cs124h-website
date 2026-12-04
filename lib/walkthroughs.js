/**
 * Walkthroughs: step-by-step guides PMs write on the site (Markdown, with an
 * optional YouTube video). Rules shared by the API and the pages; safe to
 * import on both client and server.
 *
 * Flow: a PM writes a draft and submits it; a course lead or head PM
 * publishes it or sends it back with a note. Drafts can be opened by the
 * author, reviewers, and the author's group (so a PM can share one with
 * their students right away). Published walkthroughs are public.
 */
import { isResourceTopic } from "./resourceTopics";

export const WALKTHROUGH_AUTHOR_ROLES = ["pm", "head_pm", "course_lead"];
export const WALKTHROUGH_REVIEW_ROLES = ["head_pm", "course_lead"];
export const WALKTHROUGH_STATUSES = ["draft", "submitted", "published"];

export const TITLE_MAX = 120;
export const SUMMARY_MAX = 300;
export const BODY_MAX = 60_000;

const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;

/** The 11-character video id from a YouTube link, or null. */
export function youtubeId(url) {
  if (typeof url !== "string" || !url.trim()) return null;
  let u;
  try {
    u = new URL(url.trim());
  } catch {
    return null;
  }
  const host = u.hostname.replace(/^(www|m)\./, "");
  let id = null;
  if (host === "youtu.be") id = u.pathname.slice(1).split("/")[0];
  else if (host === "youtube.com" || host === "youtube-nocookie.com") {
    if (u.pathname === "/watch") id = u.searchParams.get("v");
    else {
      const m = u.pathname.match(/^\/(embed|shorts|live)\/([^/]+)/);
      if (m) id = m[2];
    }
  }
  return id && YOUTUBE_ID.test(id) ? id : null;
}

/** "Set up Supabase!" → "set-up-supabase". */
export function slugify(title) {
  const slug = String(title ?? "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/, "");
  return slug || "walkthrough";
}

/**
 * Checks a walkthrough from the editor. Returns { values } with trimmed
 * fields ready to save, or { error } with a message for the author.
 */
export function validateWalkthrough(input) {
  if (!input || typeof input !== "object") return { error: "Please fill in the walkthrough." };
  const str = (v) => (typeof v === "string" ? v.trim() : "");
  const title = str(input.title);
  const summary = str(input.summary);
  const body = typeof input.body === "string" ? input.body.replace(/\s+$/, "") : "";
  const topic = str(input.topic);
  const video = str(input.video_url);

  if (!title) return { error: "Give the walkthrough a title." };
  if (title.length > TITLE_MAX) return { error: `Keep the title under ${TITLE_MAX} characters.` };
  if (!summary) return { error: "Add a one- or two-sentence summary so people know what they'll learn." };
  if (summary.length > SUMMARY_MAX) return { error: `Keep the summary under ${SUMMARY_MAX} characters.` };
  if (!isResourceTopic(topic)) return { error: "Choose a topic." };
  if (!body.trim() && !video) return { error: "Write the walkthrough or add a video." };
  if (body.length > BODY_MAX) return { error: `The walkthrough is too long (over ${BODY_MAX.toLocaleString("en-US")} characters).` };
  if (video && !youtubeId(video)) return { error: "Videos must be a YouTube link, like https://youtu.be/…" };

  return { values: { title, summary, topic, body, video_url: video || null } };
}

/** Who may open a walkthrough. `authorGroup` is the author's group number. */
export function canViewWalkthrough(w, viewer, authorGroup) {
  if (w.status === "published") return true;
  if (!viewer) return false;
  if (viewer.netID === w.author_net_id || WALKTHROUGH_REVIEW_ROLES.includes(viewer.role)) return true;
  return authorGroup != null && viewer.groupNumber === authorGroup;
}

/** The author edits their own; reviewers edit any. */
export const canEditWalkthrough = (w, viewer) =>
  Boolean(viewer) && (viewer.netID === w.author_net_id || WALKTHROUGH_REVIEW_ROLES.includes(viewer.role));
