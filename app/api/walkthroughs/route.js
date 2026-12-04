import { NextResponse } from "next/server";
import { supabaseServer } from "../../../lib/supabaseServer";
import { table } from "../../../lib/tables";
import { getViewer } from "../../../lib/courseData";
import { forbidden, jsonError, serverError, signInRequired } from "../../../lib/apiResponses";
import { slugify, validateWalkthrough, WALKTHROUGH_AUTHOR_ROLES, WALKTHROUGH_REVIEW_ROLES } from "../../../lib/walkthroughs";
import { authorNames, LIST_COLUMNS, refreshResources, uniqueSlug } from "../../../lib/walkthroughStore";

// Staff lists: ?view=mine (your walkthroughs, any status) or ?view=review
// (submitted ones, for course leads and head PMs).
export async function GET(request) {
  const viewer = await getViewer();
  if (!viewer) return signInRequired();
  if (!WALKTHROUGH_AUTHOR_ROLES.includes(viewer.role)) return forbidden();
  const view = new URL(request.url).searchParams.get("view");
  let query = supabaseServer.from(table("walkthroughs")).select(LIST_COLUMNS).order("updated_at", { ascending: false });
  if (view === "review") {
    if (!WALKTHROUGH_REVIEW_ROLES.includes(viewer.role)) return forbidden();
    query = query.eq("status", "submitted");
  } else {
    query = query.eq("author_net_id", viewer.netID);
  }
  const { data, error } = await query;
  if (error) return serverError();
  const names = await authorNames(data.map((w) => w.author_net_id));
  return NextResponse.json(data.map((w) => ({ ...w, author: names[w.author_net_id] })));
}

// Body: the editor's fields plus `action`: "save" (draft), "submit" (for
// review), or "publish" (reviewers only).
export async function POST(request) {
  const viewer = await getViewer();
  if (!viewer) return signInRequired();
  if (!WALKTHROUGH_AUTHOR_ROLES.includes(viewer.role)) return forbidden();
  const body = await request.json().catch(() => null);
  const { values, error: invalid } = validateWalkthrough(body);
  if (invalid) return jsonError(invalid, 400);
  const action = body.action ?? "save";
  if (!["save", "submit", "publish"].includes(action)) return jsonError("Unknown action.", 400);
  if (action === "publish" && !WALKTHROUGH_REVIEW_ROLES.includes(viewer.role)) return forbidden();

  const now = new Date().toISOString();
  try {
    const row = {
      ...values,
      slug: await uniqueSlug(slugify(values.title)),
      author_net_id: viewer.netID,
      status: action === "publish" ? "published" : action === "submit" ? "submitted" : "draft",
      published_at: action === "publish" ? now : null,
      reviewed_by: action === "publish" ? viewer.netID : null,
      created_at: now,
      updated_at: now,
    };
    const { data, error } = await supabaseServer.from(table("walkthroughs")).insert(row).select().single();
    if (error) throw error;
    if (data.status === "published") refreshResources();
    return NextResponse.json(data, { status: 201 });
  } catch {
    return serverError();
  }
}
