import { describe, it, expect, beforeEach, afterAll } from "vitest";
import { asRole, asAnonymous } from "../helpers/mockAuth";
import { makeRequest } from "../helpers/request";
import { insertUser, testClient } from "../helpers/db";
import { table } from "../../lib/tables";

const list = (await import("../../app/api/walkthroughs/route")).GET;
const create = (await import("../../app/api/walkthroughs/route")).POST;
const one = await import("../../app/api/walkthroughs/[id]/route");
const review = (await import("../../app/api/walkthroughs/[id]/review/route")).POST;

// Skipped until scripts/test-schema.sql (test_walkthroughs) has been run.
const ready = !(await testClient().from(table("walkthroughs")).select("id").limit(1)).error;

const NET_IDS = ["wt-pm", "wt-pm2", "wt-head", "wt-lead", "wt-stu"];
async function cleanup() {
  await testClient().from(table("walkthroughs")).delete().in("author_net_id", NET_IDS);
  await testClient().from(table("users")).delete().in("net_id", NET_IDS);
}

const draft = { title: "Set up Supabase", summary: "Create a project and connect it.", topic: "backend", body: "## Steps\n\n1. Sign up" };
const post = (body) => create(makeRequest("http://localhost/api/walkthroughs", { method: "POST", body }));
const put = (id, body) => one.PUT(makeRequest(`http://localhost/api/walkthroughs/${id}`, { method: "PUT", body }), { params: Promise.resolve({ id }) });
const del = (id) => one.DELETE(makeRequest(`http://localhost/api/walkthroughs/${id}`, { method: "DELETE" }), { params: Promise.resolve({ id }) });
const decide = (id, body) => review(makeRequest(`http://localhost/api/walkthroughs/${id}/review`, { method: "POST", body }), { params: Promise.resolve({ id }) });
const get = (view) => list(makeRequest(`http://localhost/api/walkthroughs?view=${view}`));

describe.skipIf(!ready)("walkthroughs API", () => {
  beforeEach(async () => {
    await cleanup();
    await insertUser({ net_id: "wt-pm", role: "PM", group_number: 1 });
    await insertUser({ net_id: "wt-pm2", role: "PM", group_number: 2 });
    await insertUser({ net_id: "wt-head", role: "HEAD" });
    await insertUser({ net_id: "wt-lead", role: "LEAD" });
    await insertUser({ net_id: "wt-stu", role: "STUDENT", group_number: 1 });
  });
  afterAll(cleanup);

  it("only staff who write walkthroughs can create them", async () => {
    asAnonymous();
    expect((await post(draft)).status).toBe(401);
    asRole("student", "wt-stu");
    expect((await post(draft)).status).toBe(403);
  });

  it("a PM drafts, submits, gets changes requested, resubmits, and a head PM publishes", async () => {
    asRole("pm", "wt-pm");
    const created = await post({ ...draft, action: "save" });
    expect(created.status).toBe(201);
    const w = await created.json();
    expect(w).toMatchObject({ slug: "set-up-supabase", status: "draft", author_net_id: "wt-pm" });

    // A PM can't publish their own.
    expect((await put(w.id, { ...draft, action: "publish" })).status).toBe(403);
    expect((await put(w.id, { ...draft, action: "submit" })).status).toBe(200);

    asRole("head_pm", "wt-head");
    expect((await get("review").then((r) => r.json())).map((x) => x.id)).toContain(w.id);
    expect((await decide(w.id, { decision: "changes", note: "" })).status).toBe(400);
    const sentBack = await (await decide(w.id, { decision: "changes", note: "Add a screenshot of the dashboard." })).json();
    expect(sentBack).toMatchObject({ status: "draft", review_note: "Add a screenshot of the dashboard.", reviewed_by: "wt-head" });

    asRole("pm", "wt-pm");
    const resubmitted = await (await put(w.id, { ...draft, body: "## Steps\n\n![dashboard](x.png)", action: "submit" })).json();
    expect(resubmitted).toMatchObject({ status: "submitted", review_note: null });

    asRole("head_pm", "wt-head");
    const published = await (await decide(w.id, { decision: "publish" })).json();
    expect(published.status).toBe("published");
    expect(published.published_at).toBeTruthy();

    // Saving a published walkthrough keeps it published.
    asRole("pm", "wt-pm");
    expect((await (await put(w.id, { ...draft, title: "Set up Supabase (updated)" })).json()).status).toBe("published");
    // ...but the author can't delete it once it's public.
    expect((await del(w.id)).status).toBe(403);
  });

  it("other PMs can't edit or delete someone else's walkthrough", async () => {
    asRole("pm", "wt-pm");
    const w = await (await post(draft)).json();
    asRole("pm", "wt-pm2");
    expect((await put(w.id, draft)).status).toBe(403);
    expect((await del(w.id)).status).toBe(403);
    expect((await decide(w.id, { decision: "publish" })).status).toBe(403);
  });

  it("course leads publish their own directly, and slugs stay unique", async () => {
    asRole("course_lead", "wt-lead");
    const a = await (await post({ ...draft, action: "publish" })).json();
    const b = await (await post({ ...draft, action: "save" })).json();
    expect(a).toMatchObject({ status: "published", slug: "set-up-supabase" });
    expect(b.slug).toBe("set-up-supabase-2");
    const w = await (await post({ ...draft, title: "Write" })).json();
    expect(w.slug).toBe("write-2");
  });

  it("lists your own walkthroughs and rejects bad input", async () => {
    asRole("pm", "wt-pm");
    expect((await post({ ...draft, video_url: "https://example.com" })).status).toBe(400);
    await post(draft);
    const mine = await (await get("mine")).json();
    expect(mine).toHaveLength(1);
    expect((await get("review")).status).toBe(403);
  });
});
