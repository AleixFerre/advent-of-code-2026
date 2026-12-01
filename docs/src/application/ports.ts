/**
 * What the use cases need from the outside world. Implemented in
 * `src/infrastructure/` and wired in `src/container.ts`.
 */
import type { DayAssets, DayMeta, Part } from "../domain/day";
import type { DayVisualization } from "../domain/visualization";

/** What a day folder declares, before it becomes a `Day`. */
export interface DayRecord {
  number: number;
  meta: DayMeta;
  assets: DayAssets;
}

/** Where days, their visualizations and their inputs come from. */
export interface DayRepository {
  list(): DayRecord[];
  loadVisualization(day: number): Promise<DayVisualization | undefined>;
  /** The day's full puzzle input, when this build has it. */
  loadInput(day: number): Promise<string | undefined>;
}

/** A part's solution source file, shown next to the canvas. */
export interface SolutionFile {
  /** File name, e.g. "day1.ts". */
  name: string;
  source: string;
}

/** Where each part's solution code comes from. Used at build time only. */
export interface SolutionRepository {
  load(day: number, part: Part): Promise<SolutionFile | undefined>;
}

export interface SurfaceFrame {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  /** Size in CSS pixels. */
  width: number;
  height: number;
}

/** What visualizations draw on. */
export interface DrawingSurface {
  /** Matches the backing store to the displayed size and returns a fresh, DPR-scaled context. */
  prepare(): SurfaceFrame;
  /** Clears the surface and shows a centered message. */
  showMessage(message: string): void;
}

/** Calls `callback` before the next repaint (requestAnimationFrame). */
export type FrameScheduler = (callback: (time: number) => void) => void;

/** Shows a short message to the user (answer, progress, errors). */
export type StatusReporter = (text: string) => void;
