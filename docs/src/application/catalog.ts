import { buildCalendar, type CalendarSlot } from "../domain/calendar";
import { createDay, type Day } from "../domain/day";
import type { DayRepository } from "./ports";

export interface Catalog {
  /** Solved days, sorted by number. */
  readonly days: readonly Day[];
  /** Every day of the event, solved or not. */
  calendar(): CalendarSlot[];
}

export function createCatalog(repository: DayRepository): Catalog {
  const days = repository
    .list()
    .map(({ number, meta, assets }) => createDay(number, meta, assets))
    .sort((a, b) => a.number - b.number);

  return {
    days,
    calendar: () => buildCalendar(days),
  };
}
