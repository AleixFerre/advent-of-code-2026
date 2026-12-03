/**
 * What the use cases need from the outside world. Implemented in
 * `src/infrastructure/` and wired in `src/container.ts`.
 */
import type { Author } from "../domain/author";
import type { DayAssets, DayMeta, Part } from "../domain/day";
import type { InputGenerator } from "../domain/input";
import type { SoundName, SoundOptions } from "../domain/sound";
import type { DayVisualization } from "../domain/visualization";

/** What a day folder declares, before it becomes a `Day`. */
export interface DayRecord {
  number: number;
  meta: DayMeta;
  assets: DayAssets;
}

/** Where days, their visualizations and their input generators come from. */
export interface DayRepository {
  list(): DayRecord[];
  loadVisualization(day: number): Promise<DayVisualization | undefined>;
  /** The day's random input generator, when it has one. */
  loadGenerator(day: number): Promise<InputGenerator | undefined>;
}

/** The languages the solutions are written in. */
export type SolutionLanguage = "ts" | "java";

/** A part's solution source file, shown next to the canvas. */
export interface SolutionFile {
  /** File name, e.g. "day1-1-aleix.ts". */
  name: string;
  /** Language of `source`, for its highlighting. */
  lang: SolutionLanguage;
  /** Alternative solutions only: the name after the part, e.g. "arnau" for "day2-2-arnau.ts". */
  variant?: string;
  /** Who wrote it: whoever its credits line names, else the repo owner. */
  author: Author;
  source: string;
}

/** Where each part's solution code comes from. Used at build time only. */
export interface SolutionRepository {
  /** The part's main solution. */
  load(day: number, part: Part): Promise<SolutionFile | undefined>;
  /** The main solution first, then its alternatives by name. */
  loadAll(day: number, part: Part): Promise<SolutionFile[]>;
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

/** Plays the stage's sounds. */
export interface SoundPlayer {
  play(name: SoundName, options?: SoundOptions): void;
  /** Quickly fades out every sound still ringing (pause, seek, new run). */
  silence(): void;
  /** Master volume, 0 to 1. */
  setVolume(volume: number): void;
  setMuted(muted: boolean): void;
  /** Whether the browser lets audio play yet: on a fresh load most need a click or key press first. */
  isUnlocked(): boolean;
  /** Calls `listener` once audio is allowed (right away if it already is). */
  onUnlock(listener: () => void): void;
}

/** Calls `callback` before the next repaint (requestAnimationFrame). */
export type FrameScheduler = (callback: (time: number) => void) => void;

/** Shows a short message to the user (answer, progress, errors). */
export type StatusReporter = (text: string) => void;
