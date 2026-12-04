import { test, expect } from "./fixtures";
import { insertUser, testClient } from "../helpers/db";
import { table } from "../../lib/tables";

const PEOPLE = [
  { net_id: "e2e-wt-pm", role: "PM", name: "Wally Writer", group_number: 7 },
  { net_id: "e2e-wt-stu", role: "STUDENT", group_number: 7 },
  { net_id: "e2e-wt-other", role: "STUDENT", group_number: 8 },
  { net_id: "e2e-wt-lead", role: "LEAD" },
];
const ids = PEOPLE.map((p) => p.net_id);
async function cleanup() {
  await testClient().from(table("walkthroughs")).delete().in("author_net_id", ids);
  await testClient().from(table("users")).delete().in("net_id", ids);
}

test.describe("walkthroughs", () => {
  test.beforeAll(async () => {
    const { error } = await testClient().from(table("walkthroughs")).select("id").limit(1);
    test.skip(Boolean(error), "test_walkthroughs not created yet (scripts/migrate-walkthroughs.sql)");
  });
  test.beforeEach(async () => {
    await cleanup();
    for (const p of PEOPLE) await insertUser(p);
  });
  test.afterAll(cleanup);

  test("a PM writes and submits, their group can read the draft, a course lead publishes, and anyone can read it", async ({ page, loginAs }) => {
    await loginAs({ netID: "e2e-wt-pm", role: "pm" });
    await page.goto("/resources");
    await page.getByRole("link", { name: "Write a walkthrough" }).click();
    await page.getByLabel("Title").fill("Call your first API");
    await page.getByLabel("Topic").selectOption("backend");
    await page.getByLabel(/Summary/).fill("Fetch JSON from a public API and show it on a page.");
    await page.getByLabel("Walkthrough text (Markdown)").fill("## Steps\n\n```js\nconst res = await fetch(url);\n```\n\n<script>alert(1)</script>");
    await page.getByRole("tab", { name: "Preview" }).click();
    await expect(page.locator("pre code")).toContainText("await fetch(url)");
    await page.getByRole("button", { name: "Submit for review" }).click();

    await expect(page).toHaveURL(/\/resources\/call-your-first-api$/);
    await expect(page.getByText("Waiting for review.")).toBeVisible();
    // Raw HTML shows as text, never runs.
    await expect(page.getByText("<script>alert(1)</script>")).toBeVisible();

    // Their group can open the draft link; another group can't.
    await loginAs({ netID: "e2e-wt-stu", role: "student" });
    await page.goto("/resources/call-your-first-api");
    await expect(page.getByRole("heading", { name: "Call your first API" })).toBeVisible();
    await loginAs({ netID: "e2e-wt-other", role: "student" });
    const res = await page.goto("/resources/call-your-first-api");
    expect(res.status()).toBe(404);

    await loginAs({ netID: "e2e-wt-lead", role: "course_lead" });
    await page.goto("/resources");
    await page.getByRole("link", { name: "Call your first API" }).first().click();
    await page.getByRole("button", { name: "Publish" }).click();
    await expect(page.getByRole("button", { name: "Unpublish" })).toBeVisible();

    await page.context().clearCookies();
    await page.goto("/resources");
    await expect(page.getByRole("heading", { name: "Backends, APIs, and data" })).toBeVisible();
    await page.getByRole("button", { name: "Walkthroughs" }).click();
    await page.getByRole("link", { name: "Call your first API" }).click();
    await expect(page.getByText("By Wally Writer")).toBeVisible();
  });
});
