/**
 * Contract every day must follow to draw on the shared canvas.
 *
 * A day opts in by adding `src/days/day-XX/visualization.ts` with a default
 * export created through `defineVisualization`. Days without that file are
 * still listed, the stage just shows a placeholder.
 */
import type { Part } from "./day";

export interface VizContext {
  canvas: HTMLCanvasElement;
  /** 2D context, already scaled to devicePixelRatio. Draw in CSS pixels. */
  ctx: CanvasRenderingContext2D;
  /** Canvas size in CSS pixels. */
  width: number;
  height: number;
  /** The day's full puzzle input ("" when this build doesn't have it), with `\n` line endings. */
  input: string;
  part: Part;
  /** Aborted whenever the run is replaced (new part, input, resize...). */
  signal: AbortSignal;
  /**
   * requestAnimationFrame loop that stops automatically when `signal` aborts.
   * Return `false` from `frame` to stop it earlier. `dt` is in milliseconds
   * (0 on the first frame).
   */
  loop(frame: (time: number, dt: number) => boolean | void): void;
  /** Writes a short message next to the player controls (e.g. progress or the answer). */
  status(text: string): void;
  /** Value chosen for each option the visualization declared, by option id. */
  options: Readonly<Record<string, string>>;
  /**
   * Hands a timeline to the stage's player, which shows play/pause, a
   * scrubbable timeline and a speed control, and starts playing it.
   */
  play(timeline: Timeline): void;
}

/**
 * An animation the player can pause, scrub and speed up. `draw(time)` must
 * depend only on `time`, so any instant can be shown in any order.
 */
export interface Timeline {
  /** Length in seconds at 1× speed. */
  duration: number;
  draw(time: number): void;
  /**
   * Speed the player follows while "auto" is on, as a function of the
   * timeline position (e.g. slow at the start, faster later).
   */
  autoSpeed?(time: number): number;
  /** Named stretches of the timeline, shown as segments of the seek bar. Sorted by `start`. */
  chapters?: readonly Chapter[];
  /** What the solution's code is doing at `time`, to highlight it next to the canvas. */
  trace?(time: number): Trace | undefined;
}

export interface Chapter {
  label: string;
  /** Timeline time (seconds at 1×) where the chapter begins. */
  start: number;
}

export interface Trace {
  /** Text of the line being executed; the first code line containing it is highlighted. */
  line: string;
  /** Variable values at this point, in display order. */
  vars?: Readonly<Record<string, string | number>>;
}

/** A select shown in the stage toolbar; its value reaches the run as `options[id]`. */
export interface VizOption {
  id: string;
  label: string;
  /** The first choice is the default. */
  choices: readonly VizChoice[];
}

export interface VizChoice {
  value: string;
  label: string;
  /** Only offered when the day's full input is available (never in production builds). */
  needsInput?: boolean;
}

/** Drops the choices that need the full input when there is none, and options left empty. */
export function availableOptions(options: readonly VizOption[], hasInput: boolean): VizOption[] {
  return options
    .map((option) => ({ ...option, choices: option.choices.filter((c) => hasInput || !c.needsInput) }))
    .filter((option) => option.choices.length > 0);
}

export function defaultOptions(options: readonly VizOption[]): Record<string, string> {
  return Object.fromEntries(
    options.filter((o) => o.choices.length > 0).map((o) => [o.id, o.choices[0]!.value]),
  );
}

export type Cleanup = () => void;

export interface DayVisualization {
  /** Parts this visualization supports. Defaults to both. */
  parts?: Part[];
  /** Extra selects for this day (e.g. which input size to animate). */
  options?: readonly VizOption[];
  run(ctx: VizContext): void | Cleanup | Promise<void | Cleanup>;
}

export function defineVisualization(viz: DayVisualization): DayVisualization {
  return viz;
}
