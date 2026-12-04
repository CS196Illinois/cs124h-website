/**
 * "Your week" on the home page for signed-in viewers: the few things that
 * need them now, worked out from the data. Each item is
 * { id, text, href, action }. Like the other loaders, failures drop an item
 * instead of breaking the page.
 */
import { getSupabaseServer } from "./supabaseServer";
import { table } from "./tables";
import { courseTodayISO } from "./dateFormat";
import { currentTerm } from "./term";
import { termFor as finalGradeTerm } from "./finalGrades";
import { checkWindowOpen } from "./sprintCheckAccess";
import { loadSprints, loadEvents, loadCompletedSprintIds, describeEvent, longDay } from "./courseData";

const ALL_GROUPS = ["course_lead", "head_pm"];
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

async function safe(fn, fallback = null) {
  try {
    return await fn();
  } catch {
    return fallback;
  }
}

/** Students in one group, or every student when `groupNumber` is undefined. */
async function loadStudents(groupNumber) {
  let query = getSupabaseServer().from(table("users")).select("net_id").eq("role", "STUDENT");
  if (groupNumber !== undefined) query = query.eq("group_number", groupNumber);
  const { data, error } = await query;
  if (error) throw error;
  return (data || []).map((u) => u.net_id);
}

/** This term's understanding check submissions, optionally limited to some students. */
async function loadSubmissions(termStart, netIDs) {
  if (netIDs?.length === 0) return [];
  let query = getSupabaseServer().from(table("actionItems")).select("net_id, grade, additional_info")
    .eq("additional_info->>kind", "sprint_check").gte("created_at", `${termStart}T00:00:00Z`);
  if (netIDs) query = query.in("net_id", netIDs);
  const { data, error } = await query;
  if (error) throw error;
  return data || [];
}

function nextOwnEvent(events) {
  const e = events.find((ev) => ev.personal);
  if (!e) return null;
  const { day, time, place } = describeEvent(e);
  return { id: "next-event", text: `Next: ${e.title}, ${[`${longDay(day)}, ${time}`, place].filter(Boolean).join(", ")}`, href: "/schedule", action: "Schedule" };
}

async function studentItems(viewer, { sprints, today, term }) {
  const items = [];
  const group = viewer.groupNumber;

  // An understanding check their PM has opened that they haven't answered.
  if (group != null) {
    const open = await safe(async () => {
      const { data } = await getSupabaseServer().from(table("sprintCheckWindows")).select("sprint_id, is_open, opened_at").eq("group_number", group).eq("is_open", true);
      return (data || []).filter((w) => checkWindowOpen(w));
    }, []);
    if (open.length) {
      const answered = new Set((await safe(() => loadSubmissions(term.from, [viewer.netID]), [])).map((s) => s.additional_info?.sprint_id));
      const sprint = sprints.find((s) => open.some((w) => w.sprint_id === s.id) && !answered.has(s.id));
      if (sprint) items.push({ id: "check-open", text: `Your Sprint ${sprint.number} understanding check is open.`, href: "/assignments#checks", action: "Answer it" });
    }
  }

  // Every sprint is required: point out ended sprints not marked complete.
  const ended = sprints.filter((s) => s.end_date < today);
  if (ended.length) {
    const done = await loadCompletedSprintIds(viewer.netID);
    const missing = ended.filter((s) => !done.has(s.id));
    if (missing.length) {
      items.push({
        id: "sprints-missing",
        text: `${missing.length === 1 ? "Sprint" : "Sprints"} ${missing.map((s) => s.number).join(", ")} ${missing.length === 1 ? "isn't" : "aren't"} marked complete yet. Every sprint is required; ask your PM if this looks wrong.`,
        href: "/assignments",
        action: "Assignments",
      });
    }
  }
  return items;
}

async function staffItems(viewer, { sprints, today, term }) {
  const items = [];
  const allGroups = ALL_GROUPS.includes(viewer.role);
  if (!allGroups && viewer.role !== "pm") return items;
  if (!allGroups && viewer.groupNumber == null) {
    return [{ id: "no-group", text: "You aren't assigned to a group yet. Ask a course lead to add you to one.", href: "/course_info#contact", action: "Contact" }];
  }

  const students = await safe(() => loadStudents(allGroups ? undefined : viewer.groupNumber), null);
  if (!students) return items;
  const scope = allGroups ? "" : " in your group";

  // Submitted understanding checks waiting for a grade.
  const submissions = await safe(() => loadSubmissions(term.from, students), []);
  const ungraded = submissions.filter((s) => s.grade == null).length;
  if (ungraded) items.push({ id: "to-grade", text: `${plural(ungraded, "understanding check")}${scope} ${ungraded === 1 ? "needs" : "need"} a grade.`, href: "/grading", action: "Grade" });

  // The most recent sprint that has ended: who isn't marked complete.
  const last = sprints.filter((s) => s.end_date < today).at(-1);
  if (last && students.length) {
    const marked = await safe(async () => {
      const { data } = await getSupabaseServer().from(table("sprintCompletions")).select("student_net_id").eq("sprint_id", last.id).in("student_net_id", students);
      return new Set((data || []).map((r) => r.student_net_id));
    }, null);
    const left = marked ? students.filter((id) => !marked.has(id)).length : 0;
    if (left) items.push({ id: "sprint-marks", text: `Sprint ${last.number}: ${plural(left, "student")}${scope} not marked complete.`, href: allGroups ? "/grading/gradebook" : "/my-group", action: allGroups ? "Gradebook" : "My group" });
  }

  // Once every sprint of the term is over, final grades are due.
  const sprintsOver = sprints.length > 0 && sprints.every((s) => s.end_date < today);
  if (sprintsOver && students.length) {
    const entered = await safe(async () => {
      const { data } = await getSupabaseServer().from(table("finalGrades")).select("net_id").eq("term", finalGradeTerm(today)).in("net_id", students);
      return (data || []).length;
    }, null);
    if (entered != null && entered < students.length) {
      items.push({ id: "final-grades", text: `Final grades: ${entered} of ${students.length}${scope} entered.`, href: "/grading/final-grades", action: "Enter grades" });
    }
  }
  return items;
}

/** Walkthroughs waiting for this reviewer, and the author's drafts sent back with changes. */
async function walkthroughItems(viewer) {
  const items = [];
  if (["head_pm", "course_lead"].includes(viewer.role)) {
    const waiting = await safe(async () => {
      const { data, error } = await getSupabaseServer().from(table("walkthroughs")).select("id").eq("status", "submitted");
      if (error) throw error;
      return data.length;
    }, 0);
    if (waiting) items.push({ id: "walkthrough-review", text: `${plural(waiting, "walkthrough")} ${waiting === 1 ? "is" : "are"} waiting for your review.`, href: "/resources", action: "Review" });
  }
  if (["pm", "head_pm", "course_lead"].includes(viewer.role)) {
    const sentBack = await safe(async () => {
      const { data, error } = await getSupabaseServer().from(table("walkthroughs")).select("slug, title")
        .eq("author_net_id", viewer.netID).eq("status", "draft").not("review_note", "is", null);
      if (error) throw error;
      return data;
    }, []);
    for (const w of sentBack) items.push({ id: `walkthrough-${w.slug}`, text: `Changes were requested on your walkthrough “${w.title}”.`, href: `/resources/${w.slug}`, action: "See the note" });
  }
  return items;
}

/** The viewer's "Your week" items, most pressing first. */
export async function getYourWeek(viewer, now = new Date()) {
  if (!viewer) return [];
  const today = courseTodayISO(now);
  const term = currentTerm(now);
  const [sprints, events] = await Promise.all([loadSprints(viewer, now), loadEvents(viewer, { since: now, limit: 60 })]);
  const ctx = { sprints, today, term };
  const [roleItems, writing] = await Promise.all([
    viewer.role === "student" ? studentItems(viewer, ctx) : staffItems(viewer, ctx),
    viewer.role === "student" ? [] : walkthroughItems(viewer),
  ]);
  const next = nextOwnEvent(events);
  return [...roleItems, ...writing, ...(next ? [next] : [])];
}
