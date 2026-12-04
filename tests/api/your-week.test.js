import { describe, it, expect, beforeEach } from "vitest";
import { insertUser, insertSprint, insertSprintCheckWindow, clearAllTestTables, testClient } from "../helpers/db";
import { table } from "../../lib/tables";
import { getYourWeek } from "../../lib/yourWeek";

// Course time Thursday, Dec 3, 2026: every sprint below has ended.
const NOW = new Date("2026-12-03T18:00:00Z");
const ids = (items) => items.map((i) => i.id);
const text = (items, id) => items.find((i) => i.id === id)?.text;

let sprint1, sprint2;
async function seed() {
  await clearAllTestTables();
  await insertUser({ net_id: "w-pm", role: "PM", group_number: 1 });
  await insertUser({ net_id: "w-s1", role: "STUDENT", group_number: 1 });
  await insertUser({ net_id: "w-s2", role: "STUDENT", group_number: 1 });
  await insertUser({ net_id: "w-s3", role: "STUDENT", group_number: 2 });
  sprint1 = await insertSprint({ number: 1, start_date: "2026-11-02", end_date: "2026-11-08" });
  sprint2 = await insertSprint({ number: 2, start_date: "2026-11-09", end_date: "2026-11-15" });
  // One ungraded check in group 1 and one in group 2; one graded in group 1.
  await testClient().from(table("actionItems")).insert([
    { net_id: "w-s1", title: "Sprint 2 Understanding Check", is_gradable: true, additional_info: { kind: "sprint_check", sprint_id: sprint2.id } },
    { net_id: "w-s3", title: "Sprint 2 Understanding Check", is_gradable: true, additional_info: { kind: "sprint_check", sprint_id: sprint2.id } },
    { net_id: "w-s2", title: "Sprint 1 Understanding Check", is_gradable: true, grade: 4, additional_info: { kind: "sprint_check", sprint_id: sprint1.id } },
  ]);
  await testClient().from(table("sprintCompletions")).insert([
    { sprint_id: sprint1.id, student_net_id: "w-s1", marked_by: "w-pm" },
    { sprint_id: sprint2.id, student_net_id: "w-s1", marked_by: "w-pm" },
  ]);
}

describe("Your week", () => {
  beforeEach(seed);

  it("is empty when signed out", async () => {
    expect(await getYourWeek(null, NOW)).toEqual([]);
  });

  it("a PM sees their group's grading, sprint marks, and final grades", async () => {
    const items = await getYourWeek({ netID: "w-pm", role: "pm", groupNumber: 1 }, NOW);
    expect(text(items, "to-grade")).toBe("1 understanding check in your group needs a grade.");
    expect(text(items, "sprint-marks")).toBe("Sprint 2: 1 student in your group not marked complete.");
    expect(text(items, "final-grades")).toBe("Final grades: 0 of 2 in your group entered.");
  });

  it("final grades drop off once every student has one", async () => {
    await testClient().from(table("finalGrades")).insert(["w-s1", "w-s2"].map((net_id) => ({ net_id, term: "Fall 2026", grade: "S", updated_by: "w-pm" })));
    const items = await getYourWeek({ netID: "w-pm", role: "pm", groupNumber: 1 }, NOW);
    expect(ids(items)).not.toContain("final-grades");
  });

  it("a PM without a group is told so", async () => {
    const items = await getYourWeek({ netID: "w-pm", role: "pm", groupNumber: null }, NOW);
    expect(ids(items)).toEqual(["no-group"]);
  });

  it("a course lead sees every group", async () => {
    const items = await getYourWeek({ netID: "w-lead", role: "course_lead", groupNumber: null }, NOW);
    expect(text(items, "to-grade")).toBe("2 understanding checks need a grade.");
    expect(text(items, "final-grades")).toBe("Final grades: 0 of 3 entered.");
  });

  it("final grades wait until the last sprint is over", async () => {
    await insertSprint({ number: 3, start_date: "2026-11-30", end_date: "2026-12-06" });
    const items = await getYourWeek({ netID: "w-lead", role: "course_lead", groupNumber: null }, NOW);
    expect(ids(items)).not.toContain("final-grades");
  });

  it("a student sees an open check they haven't answered and sprints not marked complete", async () => {
    await insertSprintCheckWindow({ sprint_id: sprint2.id, group_number: 1, is_open: true, opened_at: new Date().toISOString(), opened_by: "w-pm" });
    const items = await getYourWeek({ netID: "w-s2", role: "student", groupNumber: 1 }, NOW);
    expect(text(items, "check-open")).toBe("Your Sprint 2 understanding check is open.");
    expect(text(items, "sprints-missing")).toMatch(/^Sprints 1, 2 aren't marked complete yet/);

    // Once answered, and with every sprint marked, nothing is left.
    const s1 = await getYourWeek({ netID: "w-s1", role: "student", groupNumber: 1 }, NOW);
    expect(ids(s1)).toEqual([]);
  });
});
