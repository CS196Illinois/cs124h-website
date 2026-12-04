import { describe, it, expect, beforeEach, afterAll } from "vitest";
import { asRole, asAnonymous } from "../helpers/mockAuth";
import { makeRequest } from "../helpers/request";
import { insertUser, testClient } from "../helpers/db";
import { table } from "../../lib/tables";
import { termFor } from "../../lib/finalGrades";

const { GET, PUT } = await import("../../app/api/final-grades/route");

// Own cleanup rather than clearAllTestTables, so these tests only touch the
// rows they create.
const NET_IDS = ["lead1", "pm1", "pm0", "stu1", "stu2"];
async function cleanup() {
  await testClient().from(table("finalGrades")).delete().in("net_id", NET_IDS);
  await testClient().from(table("users")).delete().in("net_id", NET_IDS);
}
afterAll(cleanup);

const list = async (view) => GET(makeRequest(`http://localhost/api/final-grades${view ? `?view=${view}` : ""}`));
const save = (net_id, grade, percent) => PUT(makeRequest("http://localhost/api/final-grades", { method: "PUT", body: { net_id, grade, ...(percent !== undefined && { percent }) } }));
const realGrades = async () => (await testClient().from(table("finalGrades")).select("*")).data;

async function seed() {
  await cleanup();
  await insertUser({ net_id: "lead1", role: "LEAD" });
  await insertUser({ net_id: "pm1", role: "PM", group_number: 1 });
  await insertUser({ net_id: "pm0", role: "PM", group_number: null });
  await insertUser({ net_id: "stu1", role: "STUDENT", group_number: 1, name: "Ada" });
  await insertUser({ net_id: "stu2", role: "STUDENT", group_number: 2, name: "Bo" });
}

describe("termFor", () => {
  it("maps months to terms", () => {
    expect(termFor("2026-12-01")).toBe("Fall 2026");
    expect(termFor("2027-01-15")).toBe("Spring 2027");
    expect(termFor("2027-05-31")).toBe("Spring 2027");
    expect(termFor("2027-06-30")).toBe("Spring 2027");
    expect(termFor("2027-07-01")).toBe("Fall 2027");
    expect(termFor("2027-08-20")).toBe("Fall 2027");
  });
});

describe("final grades API", () => {
  beforeEach(seed);

  it("requires a signed-in staff member", async () => {
    asAnonymous();
    expect((await list()).status).toBe(401);
    asRole("student", "stu1");
    expect((await list()).status).toBe(403);
    expect((await save("stu1", "S")).status).toBe(403);
  });

  it("a PM sees and grades only their own group", async () => {
    asRole("pm", "pm1");
    const body = await (await list()).json();
    expect(body.scope).toBe("group");
    expect(body.groupNumber).toBe(1);
    expect(body.students.map((s) => s.net_id)).toEqual(["stu1"]);

    expect((await save("stu1", "S")).status).toBe(200);
    expect((await save("stu2", "S")).status).toBe(403);
    const rows = await realGrades();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ net_id: "stu1", grade: "S", updated_by: "pm1", term: termFor() });
  });

  it("changing a grade overwrites it and null clears it", async () => {
    asRole("pm", "pm1");
    await save("stu1", "S");
    await save("stu1", "U", 52);
    expect((await realGrades()).map((r) => [r.grade, Number(r.percent)])).toEqual([["U", 52]]);
    // Switching back to S drops the percent.
    await save("stu1", "S", 52);
    expect((await realGrades()).map((r) => [r.grade, r.percent])).toEqual([["S", null]]);
    const cleared = await (await save("stu1", null)).json();
    expect(cleared.grade).toBeNull();
    expect(await realGrades()).toHaveLength(0);
  });

  it("rejects anything but S, U or null, and non-students", async () => {
    asRole("course_lead", "lead1");
    expect((await save("stu1", "A")).status).toBe(400);
    expect((await save("stu1", "s")).status).toBe(400);
    expect((await save("pm1", "S")).status).toBe(404);
    expect((await save("nobody", "S")).status).toBe(404);
  });

  it("an unassigned PM gets an empty roster and cannot grade", async () => {
    asRole("pm", "pm0");
    const body = await (await list()).json();
    expect(body.students).toEqual([]);
    expect((await save("stu1", "S")).status).toBe(403);
  });

  it("course leads and head PMs see and grade everyone", async () => {
    asRole("head_pm", "head1");
    await save("stu2", "U", 61.5);
    asRole("course_lead", "lead1");
    await save("stu1", "S");
    const body = await (await list()).json();
    expect(body.scope).toBe("all");
    expect(body.students.map((s) => [s.net_id, s.grade, s.updated_by])).toEqual([
      ["stu1", "S", "lead1"], ["stu2", "U", "head1"],
    ]);
    expect(body.students.map((s) => s.percent)).toEqual([null, 61.5]);
  });

  it("a U needs a percent from 0 to under 70", async () => {
    asRole("pm", "pm1");
    for (const bad of [undefined, null, "", "abc", -1, 70, 85, "70"]) {
      const res = await save("stu1", "U", bad);
      expect(res.status, `percent ${JSON.stringify(bad)}`).toBe(400);
    }
    expect(await realGrades()).toHaveLength(0);
    for (const good of [0, "45", 69.99]) expect((await save("stu1", "U", good)).status).toBe(200);
    const saved = await (await save("stu1", "U", 64.567)).json();
    expect(saved.percent).toBe(64.57);
  });
});
