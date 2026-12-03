import { courseTodayISO } from "./dateFormat";

/** The only final grades the course gives. */
export const FINAL_GRADES = ["S", "U"];
export const FINAL_GRADE_LABELS = { S: "Satisfactory", U: "Unsatisfactory" };

/** A U must come with the student's percent grade, below this. */
export const U_PERCENT_MAX = 70;

/**
 * Checks a percent for a U grade: a number from 0 up to (not including) 70,
 * rounded to two decimals. Returns { value } or { error }.
 */
export function parseUPercent(raw) {
  const text = typeof raw === "string" ? raw.trim() : raw;
  const n = typeof text === "number" ? text : text === "" || text == null ? NaN : Number(text);
  if (!Number.isFinite(n) || n < 0 || n >= U_PERCENT_MAX) {
    return { error: `Enter the student's percent grade, from 0 to under ${U_PERCENT_MAX}.` };
  }
  return { value: Math.round(n * 100) / 100 };
}

/**
 * The term a date falls in, e.g. "Fall 2026". Final grades are keyed by term
 * so next semester's roster starts blank without anyone resetting a table.
 * January–May is spring, June–July summer, August–December fall.
 */
export function termFor(isoDate = courseTodayISO()) {
  const [year, month] = isoDate.split("-").map(Number);
  const season = month <= 5 ? "Spring" : month <= 7 ? "Summer" : "Fall";
  return `${season} ${year}`;
}
