/** Builds a link that respects the configured `base`. */
export function url(path = ""): string {
  const base = import.meta.env.BASE_URL.replace(/\/?$/, "/");
  return base + path.replace(/^\//, "");
}

export function dayUrl(day: number): string {
  return url(`day/${day}/`);
}

/** The day's link preview image (see `pages/og/day/[day].png.ts`). */
export function dayPreviewImage(day: number): string {
  return url(`og/day/${day}.png`);
}
