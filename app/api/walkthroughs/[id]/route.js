import { NextResponse } from "next/server";
import { supabaseServer } from "../../../../lib/supabaseServer";
import { table } from "../../../../lib/tables";
import { getViewer } from "../../../../lib/courseData";
import { forbidden, jsonError, serverError, signInRequired } from "../../../../lib/apiResponses";
import { canEditWalkthrough, validateWalkthrough, WALKTHROUGH_REVIEW_ROLES } from "../../../../lib/walkthroughs";
import { refreshResources } from "../../../../lib/walkthroughStore";

const NOT_FOUND = () => jsonError("We could not find that walkthrough.", 404);

async function load(id) {
  const { data, error } = await supabaseServer.from(table("walkthroughs")).select("*").eq("id", id).maybeSingle();
  if (error) throw error;
  return data;
}

/** The full walkthrough, for its editor. */
export async function GET(_request, { params }) {
  const viewer = await getViewer();
  if (!viewer) return signInRequired();
  try {
    const w = await load((await params).id);
    if (!w) return NOT_FOUND();
    if (!canEditWalkthrough(w, viewer)) return forbidden();
    return NextResponse.json(w);
  } catch {
    return serverError();
  }
}

// Body: the editor's fields plus `action`: "save", "submit", or "publish".
// Saving keeps the status, so an author can fix a typo in a published
// walkthrough; reviewers can always unpublish it.
export async function PUT(request, { params }) {
  const viewer = await getViewer();
  if (!viewer) return signInRequired();
  const body = await request.json().catch(() => null);
  const { values, error: invalid } = validateWalkthrough(body);
  if (invalid) return jsonError(invalid, 400);
  const action = body.action ?? "save";
  if (!["save", "submit", "publish"].includes(action)) return jsonError("Unknown action.", 400);
  const reviewer = WALKTHROUGH_REVIEW_ROLES.includes(viewer.role);
  if (action === "publish" && !reviewer) return forbidden();

  try {
    const w = await load((await params).id);
    if (!w) return NOT_FOUND();
    if (!canEditWalkthrough(w, viewer)) return forbidden();
    const now = new Date().toISOString();
    const update = { ...values, updated_at: now };
    if (action === "submit" && w.status !== "published") Object.assign(update, { status: "submitted", review_note: null });
    if (action === "publish") Object.assign(update, { status: "published", published_at: w.published_at ?? now, reviewed_by: viewer.netID, review_note: null });
    const { data, error } = await supabaseServer.from(table("walkthroughs")).update(update).eq("id", w.id).select().single();
    if (error) throw error;
    if (data.status === "published") refreshResources();
    return NextResponse.json(data);
  } catch {
    return serverError();
  }
}

// The author can delete their own until it's published; reviewers can delete any.
export async function DELETE(_request, { params }) {
  const viewer = await getViewer();
  if (!viewer) return signInRequired();
  try {
    const w = await load((await params).id);
    if (!w) return NOT_FOUND();
    const reviewer = WALKTHROUGH_REVIEW_ROLES.includes(viewer.role);
    if (!reviewer && !(viewer.netID === w.author_net_id && w.status !== "published")) return forbidden();
    const { error } = await supabaseServer.from(table("walkthroughs")).delete().eq("id", w.id);
    if (error) throw error;
    if (w.status === "published") refreshResources();
    return NextResponse.json({ ok: true });
  } catch {
    return serverError();
  }
}
