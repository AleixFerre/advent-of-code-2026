/**
 * What a day page shows besides the visualization: the part, whose solution
 * and which side panel tab. Each view has its own address under the day's:
 *
 *   day/3/                         part 1, main solution, code
 *   day/3/part/2/                  part 2
 *   day/3/part/2/review/           part 2, review tab
 *   day/3/part/2/arnau/            part 2, Arnau's solution
 *   day/3/part/2/arnau/review/     part 2, Arnau's solution, review tab
 *
 * Pure: no framework, DOM or storage access.
 */
import type { Author } from "./author";
import { PARTS, type Part } from "./day";

export const PANEL_TABS = ["code", "review"] as const;
export type PanelTab = (typeof PANEL_TABS)[number];

export interface DayView {
  part: Part;
  /** Author slug (see `authorSlug`); the part's main solution when missing. */
  author?: string;
  /** The panel tab; the one picked last when missing. */
  tab?: PanelTab;
}

/** How an author shows up in a URL: "arnau". */
export function authorSlug(author: Author): string {
  return author.name.toLowerCase();
}

const isTab = (value: string | undefined): value is PanelTab => PANEL_TABS.includes(value as PanelTab);

/** The path of a view below the day's, without slashes around it: "part/2/arnau/review". */
export function viewPath({ part, author, tab }: DayView): string {
  return ["part", String(part), author, tab].filter(Boolean).join("/");
}

/** Reads `viewPath`'s output back; undefined when it isn't one. */
export function parseViewPath(path: string | undefined): DayView | undefined {
  const segments = (path ?? "").split("/").filter(Boolean);
  if (segments.length === 0) return { part: PARTS[0]! };
  const [head, partText, ...rest] = segments;
  const part = Number(partText) as Part;
  if (head !== "part" || !PARTS.includes(part)) return undefined;
  const tab = rest.at(-1);
  if (isTab(tab)) rest.pop();
  if (rest.length > 1 || rest.some(isTab)) return undefined;
  const [author] = rest;
  return { part, ...(author ? { author } : {}), ...(isTab(tab) ? { tab } : {}) };
}

/**
 * Every view of a day worth an address: each part alone, with each of its
 * authors, and each of those with each of the part's tabs.
 */
export function dayViews(parts: readonly { part: Part; authors: readonly string[]; tabs: readonly PanelTab[] }[]): DayView[] {
  return parts.flatMap(({ part, authors, tabs }) =>
    [undefined, ...authors].flatMap((author) =>
      [undefined, ...tabs].map((tab) => ({ part, ...(author ? { author } : {}), ...(tab ? { tab } : {}) })),
    ),
  );
}
