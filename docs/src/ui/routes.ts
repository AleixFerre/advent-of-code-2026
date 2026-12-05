import { viewPath, type DayView } from "../domain/day-view";

/** Builds a link that respects the configured `base`. */
export function url(path = ""): string {
  const base = import.meta.env.BASE_URL.replace(/\/?$/, "/");
  return base + path.replace(/^\//, "");
}

/** The day's page; with a view, the address of that part, solution and tab (see `domain/day-view.ts`). */
export function dayUrl(day: number, view?: DayView): string {
  return url(view ? `day/${day}/${viewPath(view)}/` : `day/${day}/`);
}

/** The day's link preview image (see `pages/og/day/[day].png.ts`). */
export function dayPreviewImage(day: number): string {
  return url(`og/day/${day}.png`);
}

/** Everyone's standing over every day (see `pages/ranking.astro`). */
export function rankingUrl(): string {
  return url("ranking/");
}

/** How every solution is scored (see `pages/rubric.astro`). */
export function rubricUrl(): string {
  return url("rubric/");
}
