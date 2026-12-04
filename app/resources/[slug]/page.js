import Link from "next/link";
import { notFound } from "next/navigation";
import Markdown from "../../../components/Markdown";
import YouTubeEmbed from "../../../components/YouTubeEmbed";
import ReviewActions from "../ReviewActions";
import { getViewer } from "../../../lib/courseData";
import { loadWalkthroughBySlug } from "../../../lib/walkthroughStore";
import { canEditWalkthrough, canViewWalkthrough, WALKTHROUGH_REVIEW_ROLES } from "../../../lib/walkthroughs";
import { topicLabel } from "../../../lib/resourceTopics";
import { formatDay, courseDayOf } from "../../../lib/courseData";
import styles from "../Walkthrough.module.css";

// Drafts are visible to some signed-in people, so render per request.
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }) {
  const w = await loadWalkthroughBySlug((await params).slug);
  return { title: w?.status === "published" ? w.title : "Walkthrough" };
}

export default async function WalkthroughPage({ params }) {
  const [w, viewer] = await Promise.all([loadWalkthroughBySlug((await params).slug), getViewer()]);
  // Not found and not allowed look the same, so drafts don't leak their titles.
  if (!w || !canViewWalkthrough(w, viewer, w.authorGroup)) notFound();

  const isAuthor = viewer?.netID === w.author_net_id;
  const reviewer = WALKTHROUGH_REVIEW_ROLES.includes(viewer?.role);
  const date = w.published_at ? formatDay(courseDayOf(w.published_at), { month: "long", day: "numeric", year: "numeric" }) : null;

  return (
    <main className="page">
      <p className={styles.back}><Link href="/resources">Resources</Link> / {topicLabel(w.topic)}</p>

      {w.status !== "published" && (
        <div className={styles.banner} role="status">
          {w.status === "submitted" ? (
            <p><strong>Waiting for review.</strong> Only you, your group, and course leads and head PMs can open this page until it&apos;s published.</p>
          ) : (
            <p><strong>Draft.</strong> Only you, your group, and course leads and head PMs can open this page. {isAuthor && "Submit it for review when it's ready."}</p>
          )}
          {w.review_note && (isAuthor || reviewer) && <p className={styles.reviewNote}><strong>Requested changes:</strong> {w.review_note}</p>}
        </div>
      )}

      <article>
        <header className={styles.header}>
          <h1>{w.title}</h1>
          <p className={styles.summary}>{w.summary}</p>
          <p className={styles.byline}>
            By {w.author}{date && <> · {date}</>}
            {canEditWalkthrough(w, viewer) && <> · <Link href={`/resources/${w.slug}/edit`}>Edit</Link></>}
          </p>
        </header>

        {reviewer && <ReviewActions id={w.id} status={w.status} />}

        {w.video_url && <div className={styles.video}><YouTubeEmbed url={w.video_url} title={w.title} /></div>}
        {w.body && <Markdown>{w.body}</Markdown>}
      </article>
    </main>
  );
}
