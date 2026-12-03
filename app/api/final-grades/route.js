import { NextResponse } from "next/server";
import { supabaseServer } from "../../../lib/supabaseServer";
import { table } from "../../../lib/tables";
import { actsAsPm } from "../../../lib/roles";
import { FINAL_GRADES, parseUPercent, termFor } from "../../../lib/finalGrades";
import { forbidden, invalidInput, jsonError, serverError, signInRequired } from "../../../lib/apiResponses";
import { getSessionUser } from "../../../lib/session";

// Final S/U grades. A PM (or a web dev acting as one) sees and grades their
// own group; course leads, head PMs and lead web devs see and grade everyone.
const COURSE_WIDE_ROLES = ["course_lead", "head_pm", "lead_web_dev"];

async function caller(request) {
  const { role, netID } = await getSessionUser();
  if (!role || role === "error") return { error: signInRequired() };
  const pmView = actsAsPm(role, new URL(request.url).searchParams.get("view"));
  if (!pmView && !COURSE_WIDE_ROLES.includes(role)) return { error: forbidden() };
  return { role, netID, pmView };
}

async function loadUser(netID) {
  const { data, error } = await supabaseServer.from(table("users")).select("net_id, name, role, group_number").eq("net_id", netID).maybeSingle();
  if (error) throw error;
  return data;
}

/** Students in one group, or every student when `groupNumber` is undefined. */
async function loadStudents(groupNumber) {
  let query = supabaseServer.from(table("users")).select("net_id, name, group_number").eq("role", "STUDENT");
  if (groupNumber !== undefined) query = query.eq("group_number", groupNumber);
  const { data, error } = await query;
  if (error) throw error;
  return data ?? [];
}

/** This term's grades for the given students (all of this term's when `netIDs` is undefined). */
async function loadGrades(term, netIDs) {
  if (netIDs?.length === 0) return [];
  let query = supabaseServer.from(table("finalGrades")).select("*").eq("term", term);
  if (netIDs) query = query.in("net_id", netIDs);
  const { data, error } = await query;
  if (error) throw error;
  return data ?? [];
}

export async function GET(request) {
  const who = await caller(request);
  if (who.error) return who.error;
  const term = termFor();
  try {
    let groupNumber;
    if (who.pmView) {
      groupNumber = (await loadUser(who.netID))?.group_number ?? null;
      if (groupNumber == null) return NextResponse.json({ term, scope: "group", groupNumber: null, students: [] });
    }
    const students = await loadStudents(groupNumber);
    const grades = await loadGrades(term, who.pmView ? students.map((s) => s.net_id) : undefined);
    const byNetID = new Map(grades.map((g) => [g.net_id, g]));
    const rows = students
      .map((s) => {
        const g = byNetID.get(s.net_id);
        return {
          net_id: s.net_id, name: s.name, group_number: s.group_number,
          grade: g?.grade ?? null, percent: g?.percent == null ? null : Number(g.percent), updated_by: g?.updated_by ?? null, updated_at: g?.updated_at ?? null,
        };
      })
      .sort((a, b) => (a.group_number ?? Infinity) - (b.group_number ?? Infinity)
        || (a.name || a.net_id).localeCompare(b.name || b.net_id));
    return NextResponse.json({ term, scope: who.pmView ? "group" : "all", groupNumber: groupNumber ?? null, students: rows });
  } catch {
    return serverError();
  }
}

// Body: { net_id, grade: "S" | "U" | null, percent }. null clears the grade.
// A U needs `percent`, the student's percent grade (0 to under 70).
export async function PUT(request) {
  const who = await caller(request);
  if (who.error) return who.error;
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || typeof body.net_id !== "string" || !body.net_id) return invalidInput();
  if (body.grade !== null && !FINAL_GRADES.includes(body.grade)) return jsonError("Final grades are S or U.", 400);
  let percent = null;
  if (body.grade === "U") {
    const parsed = parseUPercent(body.percent);
    if (parsed.error) return jsonError(parsed.error, 400);
    percent = parsed.value;
  }

  const term = termFor();
  try {
    const student = await loadUser(body.net_id);
    if (student?.role !== "STUDENT") return jsonError("We could not find that student.", 404);
    if (who.pmView) {
      const myGroup = (await loadUser(who.netID))?.group_number ?? null;
      if (myGroup == null || student.group_number !== myGroup) {
        return jsonError("You can only enter final grades for students in your group.", 403);
      }
    }

    if (body.grade === null) {
      const { error } = await supabaseServer.from(table("finalGrades")).delete().eq("net_id", student.net_id).eq("term", term);
      if (error) throw error;
      return NextResponse.json({ net_id: student.net_id, grade: null, percent: null, updated_by: null, updated_at: null });
    }

    const row = { net_id: student.net_id, term, grade: body.grade, percent, updated_by: who.netID, updated_at: new Date().toISOString() };
    const { data, error } = await supabaseServer.from(table("finalGrades"))
      .upsert(row, { onConflict: "net_id,term" }).select().single();
    if (error) throw error;
    return NextResponse.json({ ...data, percent: data.percent == null ? null : Number(data.percent) });
  } catch {
    return serverError();
  }
}
