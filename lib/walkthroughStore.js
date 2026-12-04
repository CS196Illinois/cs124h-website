/**
 * Server-side reads for walkthroughs. Each swallows errors (including the
 * table not existing before scripts/migrate-walkthroughs.sql runs) and
 * returns an empty result.
 */
import { getSupabaseServer } from "./supabaseServer";
import { revalidatePath } from "next/cache";
import { table } from "./tables";

export const LIST_COLUMNS = "id, slug, title, summary, topic, video_url, author_net_id, status, review_note, published_at, updated_at";

/** Name for each NetID (falls back to the NetID). */
export async function authorNames(netIDs) {
  const ids = [...new Set(netIDs)].filter(Boolean);
  if (!ids.length) return {};
  try {
    const { data } = await getSupabaseServer().from(table("users")).select("net_id, name").in("net_id", ids);
    return Object.fromEntries(ids.map((id) => [id, data?.find((u) => u.net_id === id)?.name || id]));
  } catch {
    return Object.fromEntries(ids.map((id) => [id, id]));
  }
}

/** Published walkthroughs, newest first, with author names. */
export async function loadPublishedWalkthroughs() {
  try {
    const { data, error } = await getSupabaseServer().from(table("walkthroughs")).select(LIST_COLUMNS)
      .eq("status", "published").order("published_at", { ascending: false });
    if (error) return [];
    const names = await authorNames(data.map((w) => w.author_net_id));
    return data.map((w) => ({ ...w, author: names[w.author_net_id] }));
  } catch {
    return [];
  }
}

/** One walkthrough by slug with its author's name and group, or null. */
export async function loadWalkthroughBySlug(slug) {
  try {
    const { data, error } = await getSupabaseServer().from(table("walkthroughs")).select("*").eq("slug", slug).maybeSingle();
    if (error || !data) return null;
    const { data: author } = await getSupabaseServer().from(table("users")).select("name, group_number").eq("net_id", data.author_net_id).maybeSingle();
    return { ...data, author: author?.name || data.author_net_id, authorGroup: author?.group_number ?? null };
  } catch {
    return null;
  }
}

/** A slug based on the title that no other walkthrough uses yet. */
// Paths under /resources that are pages, not walkthroughs.
const RESERVED_SLUGS = new Set(["write"]);

export async function uniqueSlug(base) {
  const { data, error } = await getSupabaseServer().from(table("walkthroughs")).select("slug").like("slug", `${base}%`);
  if (error) throw error;
  const taken = new Set((data || []).map((r) => r.slug));
  if (!taken.has(base) && !RESERVED_SLUGS.has(base)) return base;
  for (let n = 2; ; n++) if (!taken.has(`${base}-${n}`)) return `${base}-${n}`;
}

/** Rebuild the cached Resources page after a walkthrough changes (no-op outside a request). */
export function refreshResources() {
  try {
    revalidatePath("/resources");
  } catch {
    // Not inside a Next.js request (tests); nothing is cached.
  }
}
