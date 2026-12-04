/**
 * Topics for everything on Resources: walkthroughs, lecture videos, and
 * blog posts. Safe to import on both client and server.
 */
export const RESOURCE_TOPICS = [
  { id: "setup", label: "Setup and tools", hint: "Git, editors, environments, deploying" },
  { id: "web", label: "Web and mobile", hint: "Frontends, React, apps" },
  { id: "backend", label: "Backends, APIs, and data", hint: "Supabase, databases, APIs, scraping" },
  { id: "ai", label: "AI and machine learning", hint: "Models, LLMs, training" },
  { id: "cs", label: "CS concepts", hint: "How things work underneath" },
  { id: "other", label: "Other", hint: "" },
];

const BY_ID = Object.fromEntries(RESOURCE_TOPICS.map((t) => [t.id, t]));

export const isResourceTopic = (id) => Object.hasOwn(BY_ID, id);

/** A topic id, falling back to "other" for anything unknown or missing. */
export const topicOf = (id) => (isResourceTopic(id) ? id : "other");

export const topicLabel = (id) => BY_ID[topicOf(id)].label;
