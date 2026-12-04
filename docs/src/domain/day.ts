/**
 * A puzzle day as the site sees it: what it declares and what it ships.
 * Pure: no framework, DOM or storage access.
 */
import type { DayReview } from "./review";

export type Part = 1 | 2;
export const PARTS: readonly Part[] = [1, 2];

/** Static info about a day, declared in `src/days/day-XX/meta.ts`. */
export interface DayMeta {
  /** Puzzle title, e.g. "Historian Hysteria". */
  title?: string;
  /** Short note about the approach or what the visualization shows. */
  description?: string;
  /**
   * Frame of the visualization shown in the day's link preview, as a share
   * of its seek bar: 0 is the start, 1 (the default) the last frame.
   * Takes effect on the next `bun run og:capture`.
   */
  previewFrame?: number;
}

export function defineDay(meta: DayMeta): DayMeta {
  return meta;
}

/** What a day folder ships besides its metadata. */
export interface DayAssets {
  hasVisualization: boolean;
  /** What each part asks and how each solution rates (`review.ts`). */
  review?: DayReview;
}

export interface Day {
  number: number;
  /** "Day N". */
  label: string;
  /** Puzzle title, if declared. */
  puzzleTitle?: string;
  /** Puzzle title if declared, otherwise the label. */
  title: string;
  description?: string;
  hasVisualization: boolean;
  /** See `DayMeta.previewFrame`. */
  previewFrame: number;
  /** See `DayAssets.review`. */
  review?: DayReview;
}

export function createDay(number: number, meta: DayMeta, assets: DayAssets): Day {
  const label = `Day ${number}`;
  return {
    number,
    label,
    puzzleTitle: meta.title,
    title: meta.title ?? label,
    description: meta.description,
    hasVisualization: assets.hasVisualization,
    previewFrame: Math.min(1, Math.max(0, meta.previewFrame ?? 1)),
    ...(assets.review ? { review: assets.review } : {}),
  };
}

/**
 * Line endings as `\n`, and no newline at the end: shaped like the real
 * puzzle inputs, which the solutions read without trimming.
 */
export function normalizeInput(raw: string): string {
  return raw.replace(/\r\n/g, "\n").replace(/\n+$/, "");
}
