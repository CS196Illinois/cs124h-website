import { test, expect } from "./fixtures";
import { insertUser, testClient } from "../helpers/db";
import { table } from "../../lib/tables";

const PEOPLE = [
  { net_id: "e2e-fg-lead", role: "LEAD" },
  { net_id: "e2e-fg-pm", role: "PM", group_number: 1 },
  { net_id: "e2e-fg-stu1", role: "STUDENT", name: "Ada Final", group_number: 1 },
  { net_id: "e2e-fg-stu2", role: "STUDENT", name: "Bo Final", group_number: 1 },
  { net_id: "e2e-fg-stu3", role: "STUDENT", name: "Cy Final", group_number: 2 },
];
const ids = PEOPLE.map((p) => p.net_id);

async function cleanup() {
  await testClient().from(table("finalGrades")).delete().in("net_id", ids);
  await testClient().from(table("users")).delete().in("net_id", ids);
}

const row = (page, name) => page.getByRole("cell", { name, exact: true }).locator("xpath=ancestor::tr[1]");

test.describe("final grades", () => {
  test.beforeEach(async () => {
    await cleanup();
    for (const p of PEOPLE) await insertUser(p);
  });
  test.afterAll(cleanup);

  test("a PM enters S/U for their group and a course lead reviews and exports", async ({ page, loginAs }) => {
    await loginAs({ netID: "e2e-fg-pm", role: "pm" });
    await page.goto("/user/pm/final_grades");
    await expect(page.getByText(/Group 1 · .* · 0 of 2 entered/)).toBeVisible();
    await expect(page.getByRole("cell", { name: "Cy Final" })).toHaveCount(0);

    await row(page, "Ada Final").getByRole("button", { name: "Satisfactory", exact: true }).click();
    // A U asks for a percent under 70 before it saves.
    await row(page, "Bo Final").getByRole("button", { name: "Unsatisfactory" }).click();
    await expect(page.getByText(/1 of 2 entered/)).toBeVisible();
    const percent = row(page, "Bo Final").getByRole("spinbutton", { name: /Percent grade for Bo Final/ });
    await percent.fill("75");
    await row(page, "Bo Final").getByRole("button", { name: "Save U" }).click();
    await expect(row(page, "Bo Final").getByRole("alert")).toContainText("under 70");
    await expect(page.getByText(/1 of 2 entered/)).toBeVisible();
    await percent.fill("55");
    await page.screenshot({ path: "test-results/final-grades-pm-percent.png" });
    await percent.press("Enter");
    await expect(page.getByText(/2 of 2 entered/)).toBeVisible();
    await expect(row(page, "Bo Final").getByRole("button", { name: /Percent 55%/ })).toBeVisible();
    await expect(page.getByText("Saving…")).toHaveCount(0);
    await expect(row(page, "Bo Final").getByRole("button", { name: "Unsatisfactory" })).toHaveAttribute("aria-pressed", "true");
    await page.screenshot({ path: "test-results/final-grades-pm.png", fullPage: true });

    // Saved, not just shown: a reload keeps both grades.
    await page.reload();
    await expect(row(page, "Ada Final").getByRole("button", { name: "Satisfactory", exact: true })).toHaveAttribute("aria-pressed", "true");
    await expect(row(page, "Bo Final").getByRole("button", { name: /Percent 55%/ })).toBeVisible();

    // Clicking the selected grade clears it.
    await row(page, "Bo Final").getByRole("button", { name: "Unsatisfactory" }).click();
    await expect(page.getByText(/1 of 2 entered/)).toBeVisible();
    await expect(page.getByText("Saving…")).toHaveCount(0);

    await loginAs({ netID: "e2e-fg-lead", role: "course_lead" });
    await page.goto("/user/course_lead/final_grades");
    await expect(row(page, "Cy Final")).toBeVisible();
    await expect(row(page, "Ada Final")).toContainText("e2e-fg-pm");

    await page.getByRole("button", { name: /Not entered/ }).click();
    await expect(row(page, "Ada Final")).toHaveCount(0);
    await expect(row(page, "Bo Final")).toBeVisible();
    await page.screenshot({ path: "test-results/final-grades-lead.png", fullPage: true });

    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: "Export CSV" }).click(),
    ]);
    expect(download.suggestedFilename()).toMatch(/^final-grades-.+\.csv$/);
    const csv = await (await download.createReadStream()).toArray();
    const text = Buffer.concat(csv).toString();
    expect(text).toContain("e2e-fg-stu1");
    expect(text.split("\r\n")[0]).toBe("Group,Name,NetID,Final Grade,Percent (U only),Entered By,Entered At");

    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: "test-results/final-grades-lead-mobile.png", fullPage: true });
  });
});
