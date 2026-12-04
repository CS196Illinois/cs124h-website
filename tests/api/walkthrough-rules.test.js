import { describe, it, expect } from "vitest";
import { canEditWalkthrough, canViewWalkthrough, slugify, validateWalkthrough, youtubeId } from "../../lib/walkthroughs";
import { topicOf } from "../../lib/resourceTopics";

const good = { title: "Set up Supabase", summary: "Create a project and connect it.", topic: "backend", body: "## Steps", video_url: "" };

describe("walkthrough rules", () => {
  it("reads the video id from every common YouTube link", () => {
    for (const url of ["https://www.youtube.com/watch?v=dQw4w9WgXcQ", "https://youtu.be/dQw4w9WgXcQ?t=3", "https://m.youtube.com/watch?v=dQw4w9WgXcQ&list=x", "https://www.youtube.com/shorts/dQw4w9WgXcQ", "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ"]) {
      expect(youtubeId(url)).toBe("dQw4w9WgXcQ");
    }
    for (const url of ["", "not a url", "https://vimeo.com/123", "https://youtube.com/watch?v=short", "javascript:alert(1)"]) {
      expect(youtubeId(url)).toBeNull();
    }
  });

  it("makes readable slugs", () => {
    expect(slugify("Set up Supabase!")).toBe("set-up-supabase");
    expect(slugify("  Intro to APIs (part 1) ")).toBe("intro-to-apis-part-1");
    expect(slugify("Café résumé")).toBe("cafe-resume");
    expect(slugify("!!!")).toBe("walkthrough");
  });

  it("validates the editor's fields", () => {
    expect(validateWalkthrough(good).values).toEqual({ ...good, video_url: null });
    expect(validateWalkthrough({ ...good, title: " " }).error).toMatch(/title/);
    expect(validateWalkthrough({ ...good, summary: "" }).error).toMatch(/summary/);
    expect(validateWalkthrough({ ...good, topic: "nope" }).error).toMatch(/topic/);
    expect(validateWalkthrough({ ...good, body: "", video_url: "" }).error).toMatch(/Write the walkthrough or add a video/);
    expect(validateWalkthrough({ ...good, body: "", video_url: "https://youtu.be/dQw4w9WgXcQ" }).values.video_url).toBe("https://youtu.be/dQw4w9WgXcQ");
    expect(validateWalkthrough({ ...good, video_url: "https://example.com/v" }).error).toMatch(/YouTube/);
  });

  it("drafts are open to the author, reviewers, and the author's group only", () => {
    const draft = { status: "draft", author_net_id: "pm1" };
    expect(canViewWalkthrough(draft, null, 3)).toBe(false);
    expect(canViewWalkthrough(draft, { netID: "pm1", role: "pm" }, 3)).toBe(true);
    expect(canViewWalkthrough(draft, { netID: "lead", role: "course_lead" }, 3)).toBe(true);
    expect(canViewWalkthrough(draft, { netID: "s1", role: "student", groupNumber: 3 }, 3)).toBe(true);
    expect(canViewWalkthrough(draft, { netID: "s2", role: "student", groupNumber: 4 }, 3)).toBe(false);
    expect(canViewWalkthrough(draft, { netID: "pm2", role: "pm", groupNumber: null }, null)).toBe(false);
    expect(canViewWalkthrough({ ...draft, status: "published" }, null, 3)).toBe(true);
  });

  it("only the author and reviewers can edit", () => {
    const w = { author_net_id: "pm1" };
    expect(canEditWalkthrough(w, { netID: "pm1", role: "pm" })).toBe(true);
    expect(canEditWalkthrough(w, { netID: "head", role: "head_pm" })).toBe(true);
    expect(canEditWalkthrough(w, { netID: "pm2", role: "pm" })).toBe(false);
    expect(canEditWalkthrough(w, null)).toBe(false);
  });

  it("files unknown topics under Other", () => {
    expect(topicOf("ai")).toBe("ai");
    expect(topicOf(null)).toBe("other");
    expect(topicOf("bogus")).toBe("other");
  });
});
