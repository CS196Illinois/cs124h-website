import { NextResponse } from "next/server";
import { supabaseServer } from "../../../../../lib/supabaseServer";
import { table } from "../../../../../lib/tables";
import { getViewer } from "../../../../../lib/courseData";
import { forbidden, jsonError, serverError, signInRequired } from "../../../../../lib/apiResponses";
import { WALKTHROUGH_REVIEW_ROLES } from "../../../../../lib/walkthroughs";
import { refreshResources } from "../../../../../lib/walkthroughStore";

const NOTE_MAX = 2000;

// Course leads and head PMs. Body: { decision, note }:
//   "publish"   make it public
//   "changes"   send it back to the author as a draft, with a note (required)
//   "unpublish" take a published walkthrough down (back to draft)
export async function POST(request, { params }) {
  const viewer = await getViewer();
  if (!viewer) return signInRequired();
  if (!WALKTHROUGH_REVIEW_ROLES.includes(viewer.role)) return forbidden();
  const body = await request.json().catch(() => null);
  const decision = body?.decision;
  const note = typeof body?.note === "string" ? body.note.trim() : "";
  if (!["publish", "changes", "unpublish"].includes(decision)) return jsonError("Choose publish, request changes, or unpublish.", 400);
  if (decision === "changes" && !note) return jsonError("Tell the author what to change.", 400);
  if (note.length > NOTE_MAX) return jsonError(`Keep the note under ${NOTE_MAX} characters.`, 400);

  try {
    const { id } = await params;
    const { data: w, error: loadError } = await supabaseServer.from(table("walkthroughs")).select("id, status, published_at").eq("id", id).maybeSingle();
    if (loadError) throw loadError;
    if (!w) return jsonError("We could not find that walkthrough.", 404);
    const now = new Date().toISOString();
    const update = decision === "publish"
      ? { status: "published", published_at: w.published_at ?? now, review_note: null }
      : { status: "draft", review_note: note || null };
    const { data, error } = await supabaseServer.from(table("walkthroughs"))
      .update({ ...update, reviewed_by: viewer.netID, updated_at: now }).eq("id", w.id).select().single();
    if (error) throw error;
    refreshResources();
    return NextResponse.json(data);
  } catch {
    return serverError();
  }
}
