"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import styles from "./Grading.module.css";

/** Sub-pages of Grading. `tabs` comes from the layout, which knows the role. */
export default function GradingTabs({ tabs }) {
  const path = usePathname();
  return (
    <nav className={styles.tabs} aria-label="Grading">
      {tabs.map((t) => (
        <Link key={t.href} href={t.href} aria-current={path === t.href ? "page" : undefined}>
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
