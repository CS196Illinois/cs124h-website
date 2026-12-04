import { test, expect } from "./fixtures";
import { insertUser, insertSprint, insertSprintCheckWindow, insertEvent, testClient } from "../helpers/db";
import { table } from "../../lib/tables";

// Regenerates the PM guide's pictures in public/guide/ from the real UI,
// with made-up students. Off by default; run it after the UI changes:
//   GUIDE_SHOTS=1 npx playwright test guide-screenshots
test.skip(!process.env.GUIDE_SHOTS, "set GUIDE_SHOTS=1 to regenerate the PM guide screenshots");
test.use({ viewport: { width: 1100, height: 900 }, deviceScaleFactor: 2, colorScheme: "light" });

const PM = "guide-pm";
const STUDENTS = [
  { net_id: "apark2", name: "Ada Park" },
  { net_id: "bortiz3", name: "Ben Ortiz" },
  { net_id: "cnguyen", name: "Chloe Nguyen" },
  { net_id: "dshah7", name: "Dev Shah" },
];
const GROUP = 42;
const ids = [PM, ...STUDENTS.map((s) => s.net_id)];
const day = (offset) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

let sprint;
async function cleanup() {
  if (sprint) await testClient().from(table("sprints")).delete().eq("id", sprint.id);
  await testClient().from(table("events")).delete().eq("created_by", PM);
  await testClient().from(table("actionItems")).delete().in("net_id", ids);
  await testClient().from(table("finalGrades")).delete().in("net_id", ids);
  await testClient().from(table("users")).delete().in("net_id", ids);
}

test.beforeAll(async () => {
  await cleanup();
  await insertUser({ net_id: PM, name: "Guide PM", role: "PM", group_number: GROUP });
  for (const s of STUDENTS) await insertUser({ ...s, role: "STUDENT", group_number: GROUP });
  sprint = await insertSprint({
    number: 4, goal: "Connect the frontend to your database", start_date: day(-3), end_date: day(3),
    check_questions: ["What did you build this week, and why that way?", "What will you finish before the next meeting?"], check_max_score: 10,
  });
  await insertSprintCheckWindow({ sprint_id: sprint.id, group_number: GROUP, is_open: true, opened_by: PM });
  // Same shape as /api/sprints/[id]/check/submit writes.
  const check = (net_id, grade) => ({
    net_id, title: "Sprint 4 Understanding Check", description: "…", is_done: true, is_gradable: true, max_score: 10, grade,
    created_at: new Date(Date.now() - 60_000).toISOString(), completion_date: new Date().toISOString(), assigned_by: PM,
    batch_id: sprint.id, sprint_id: sprint.id,
    additional_info: { kind: "sprint_check", sprint_id: sprint.id, questions: sprint.check_questions, answers: ["…", "…"] },
  });
  await testClient().from(table("actionItems")).insert([check("apark2", 9), check("bortiz3", null)]);
  await testClient().from(table("sprintCompletions")).insert({ sprint_id: sprint.id, student_net_id: "apark2", marked_by: PM });
  const start = new Date(Date.now() - 10 * 60_000);
  await insertEvent({
    title: "Group 42 weekly meeting", created_by: PM, location: "Siebel 1404", start_time: start.toISOString(),
    end_time: new Date(start.getTime() + 60 * 60_000).toISOString(), audience_type: "groups", audience_values: [String(GROUP)],
    check_in_open: true, check_in_opened_at: start.toISOString(),
  });
  await testClient().from(table("finalGrades")).insert([
    { net_id: "apark2", term: termName(), grade: "S", updated_by: PM },
    { net_id: "bortiz3", term: termName(), grade: "U", percent: 58, updated_by: PM },
  ]);
});
test.afterAll(cleanup);

function termName() {
  const [y, m] = day(0).split("-").map(Number);
  return m <= 6 ? `Spring ${y}` : `Fall ${y}`;
}

test("PM guide screenshots", async ({ page, loginAs }) => {
  await loginAs({ netID: PM, role: "pm" });

  await page.goto("/grading");
  const panel = page.getByText("Understanding Check", { exact: true }).locator("xpath=ancestor::div[contains(@class, 'panel')][1]");
  await expect(panel.getByText("Ready to grade")).toBeVisible();
  await panel.screenshot({ path: "public/guide/pm-understanding-check.png" });

  await page.goto("/events");
  const events = page.locator("table").first();
  await expect(events.getByText("Check-in code", { exact: false })).toBeVisible();
  await page.waitForTimeout(500);
  await events.screenshot({ path: "public/guide/pm-events.png" });

  await page.goto("/my-group");
  await expect(page.getByRole("button", { name: /Done/ })).toBeVisible();
  const roster = page.getByRole("button", { name: "Export CSV" }).locator("xpath=ancestor::div[contains(@class, 'panel')][1]");
  await roster.screenshot({ path: "public/guide/pm-students.png" });

  await page.goto("/grading/final-grades");
  const grades = page.getByRole("table");
  await expect(grades.getByText("Chloe Nguyen")).toBeVisible();
  await grades.screenshot({ path: "public/guide/pm-final-grades.png" });
});
