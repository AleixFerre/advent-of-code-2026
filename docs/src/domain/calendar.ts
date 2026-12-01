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
