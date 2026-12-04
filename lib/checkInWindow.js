/**
 * When check-in for an event is possible. Safe to import on both client and
 * server (lib/events.js re-exports these for API routes).
 */

// Check-in stays available this long past an event's end time, in case the
// event runs long. After that it auto-closes and can't be reopened.
export const CHECK_IN_GRACE_MS = 60 * 60 * 1000;

/** True once an event is past its end time plus the check-in grace period. */
export function checkInWindowClosed(event, now = Date.now()) {
  const end = Date.parse(event?.end_time);
  return Number.isFinite(end) && end + CHECK_IN_GRACE_MS <= now;
}

/** Whether students can check in to an event right now: opened by a host, and not past the grace period. */
export const checkInOpen = (event, now = Date.now()) => Boolean(event?.check_in_open) && !checkInWindowClosed(event, now);
