import type { Day } from "./day";

export const YEAR = 2026;
/** Advent of Code has 12 puzzles per year since 2025. */
export const TOTAL_DAYS = 12;

/** One cell of the calendar; `day` is missing while the puzzle isn't solved. */
export interface CalendarSlot {
  number: number;
  day?: Day;
}

export function buildCalendar(days: readonly Day[], total = TOTAL_DAYS): CalendarSlot[] {
  const byNumber = new Map(days.map((day) => [day.number, day]));
  return Array.from({ length: total }, (_, i) => ({ number: i + 1, day: byNumber.get(i + 1) }));
}

/** Puzzles unlock at midnight US Eastern time, which is 05:00 UTC in December. */
const UNLOCK_HOUR_UTC = 5;

/** When day `day`'s puzzle comes out. */
export function unlockTime(day: number, year = YEAR): Date {
  return new Date(Date.UTC(year, 11, day, UNLOCK_HOUR_UTC));
}

export function isUnlocked(day: number, now: Date, year = YEAR): boolean {
  return now.getTime() >= unlockTime(day, year).getTime();
}

/** The next day to unlock after `now`, or undefined once every puzzle is out. */
export function nextUnlock(now: Date, total = TOTAL_DAYS, year = YEAR): number | undefined {
  for (let day = 1; day <= total; day++) {
    if (!isUnlocked(day, now, year)) return day;
  }
  return undefined;
}
