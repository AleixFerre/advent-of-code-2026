/** Builds a link that respects the configured `base`. */
export function url(path = ""): string {
  const base = import.meta.env.BASE_URL.replace(/\/?$/, "/");
  return base + path.replace(/^\//, "");
}

export function dayUrl(day: number): string {
  return url(`day/${day}/`);
}
