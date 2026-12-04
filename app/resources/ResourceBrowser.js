"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { RESOURCE_TOPICS, topicOf } from "../../lib/resourceTopics";
import styles from "./Resources.module.css";

const KINDS = [
  { id: "all", label: "All" },
  { id: "walkthrough", label: "Walkthroughs" },
  { id: "video", label: "Videos" },
  { id: "article", label: "Articles" },
];
const KIND_LABEL = { walkthrough: "Walkthrough", video: "Video", article: "Article" };

function Item({ item }) {
  const link = item.internal
    ? <Link href={item.href} className={styles.itemTitle}>{item.title}</Link>
    : <a href={item.href} target="_blank" rel="noopener noreferrer" className={styles.itemTitle}>{item.title}</a>;
  return (
    <li className={styles.item}>
      {item.image && (
        // eslint-disable-next-line @next/next/no-img-element -- thumbnails come from wherever the video is hosted
        <img src={item.image} alt="" className={styles.thumb} loading="lazy" />
      )}
      <div className={styles.itemText}>
        {link}
        <span className={styles.itemMeta}>
          <span className={styles.kind}>{KIND_LABEL[item.kind]}</span>
          {item.by && <span>{item.by}</span>}
        </span>
        {item.summary && <p>{item.summary}</p>}
      </div>
    </li>
  );
}

/**
 * Everything on Resources, grouped by topic, with a search box and a type
 * filter. `items`: { key, kind, title, by, summary, href, internal, image, topic }.
 */
export default function ResourceBrowser({ items }) {
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState("all");

  const groups = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    const shown = items.filter((item) => {
      if (kind !== "all" && item.kind !== kind) return false;
      const haystack = `${item.title} ${item.by || ""} ${item.summary || ""}`.toLowerCase();
      return words.every((w) => haystack.includes(w));
    });
    return RESOURCE_TOPICS
      .map((topic) => ({ topic, items: shown.filter((item) => topicOf(item.topic) === topic.id) }))
      .filter((g) => g.items.length);
  }, [items, query, kind]);

  return (
    <>
      <div className={styles.toolbar}>
        <input
          type="search"
          className={styles.search}
          placeholder="Search resources"
          aria-label="Search resources"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <div className={styles.kinds} role="group" aria-label="Type">
          {KINDS.map((k) => (
            <button key={k.id} type="button" aria-pressed={kind === k.id} onClick={() => setKind(k.id)}>{k.label}</button>
          ))}
        </div>
      </div>

      {groups.length ? (
        <>
          {groups.length > 1 && (
            <nav className={styles.topicNav} aria-label="Topics">
              {groups.map((g) => <a key={g.topic.id} href={`#topic-${g.topic.id}`}>{g.topic.label}</a>)}
            </nav>
          )}
          {groups.map((g) => (
            <section key={g.topic.id} id={`topic-${g.topic.id}`} className={styles.section} aria-labelledby={`topic-${g.topic.id}-heading`}>
              <h2 id={`topic-${g.topic.id}-heading`}>{g.topic.label}</h2>
              <ul className={styles.items}>
                {g.items.map((item) => <Item key={item.key} item={item} />)}
              </ul>
            </section>
          ))}
        </>
      ) : (
        <p className={styles.empty}>{items.length ? "Nothing matches. Try another word or type." : "Nothing has been posted yet."}</p>
      )}
    </>
  );
}
