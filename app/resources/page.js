import styles from "./Resources.module.css";
import { getSupabaseServer } from "../../lib/supabaseServer";
import { table } from "../../lib/tables";
import { SITE } from "../../lib/siteConfig";
import StaffGuide from "./StaffGuide";
import StaffWalkthroughs from "./StaffWalkthroughs";
import ResourceBrowser from "./ResourceBrowser";
import { loadPublishedWalkthroughs } from "../../lib/walkthroughStore";

export const metadata = { title: "Resources" };

// Server-rendered from Supabase at build time; without this, edits to the
// resources table would need a full redeploy to ever show up.
export const revalidate = 60;

const external = { target: "_blank", rel: "noopener noreferrer" };

async function getResources() {
  try {
    const { data } = await getSupabaseServer()
      .from(table("resources"))
      .select("*")
      .order("item_order", { ascending: true });
    return data ?? [];
  } catch {
    return [];
  }
}

export default async function ResourcesPage() {
  const [rows, walkthroughs] = await Promise.all([getResources(), loadPublishedWalkthroughs()]);

  const items = [
    ...walkthroughs.map((w) => ({
      key: `w-${w.id}`, kind: "walkthrough", title: w.title, by: w.author, summary: w.summary,
      href: `/resources/${w.slug}`, internal: true, topic: w.topic,
    })),
    ...rows.filter((r) => r.type === "presentation").map((r) => ({
      key: `r-${r.id}`, kind: "video", title: r.title, by: (r.members || []).join(", "), summary: r.description,
      href: r.external_url, image: r.image_url, topic: r.topic,
    })),
    ...rows.filter((r) => r.type === "blog_post").map((r) => ({
      key: `r-${r.id}`, kind: "article", title: r.title, by: (r.members || []).join(", "), summary: r.description,
      href: r.external_url, topic: r.topic,
    })),
  ];

  return (
    <main className="page">
      <header className="pageHeading">
        <h1>Resources</h1>
        <p>Walkthroughs, lecture videos, and articles from PMs and students, sorted by topic. Free for anyone to learn from.</p>
      </header>

      <StaffWalkthroughs />

      <ResourceBrowser items={items} />

      <section aria-labelledby="vault-heading" className={styles.section}>
        <h2 id="vault-heading">Resource vault</h2>
        <p className={styles.vault}>
          A public Notion page of outside resources that PMs and students have collected over the semesters, sorted by
          topic. <a href={SITE.links.resourceVault} {...external}>Open the resource vault</a>.
        </p>
      </section>

      <StaffGuide />
    </main>
  );
}
