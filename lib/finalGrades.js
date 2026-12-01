import { courseTodayISO } from "./dateFormat";

/** The only final grades the course gives. */
export const FINAL_GRADES = ["S", "U"];
export const FINAL_GRADE_LABELS = { S: "Satisfactory", U: "Unsatisfactory" };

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
