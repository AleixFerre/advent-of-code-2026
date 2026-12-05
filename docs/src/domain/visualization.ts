/**
 * Contract every day must follow to draw on the shared canvas.
 *
 * A day opts in by adding `src/days/day-XX/visualization.ts` with a default
 * export created through `defineVisualization`. Days without that file are
 * still listed, the stage just shows a placeholder.
 */
import type { Part } from "./day";
import type { FullInput } from "./input";
import type { SoundCue, SoundName, SoundOptions } from "./sound";

export interface VizContext {
  canvas: HTMLCanvasElement;
  /** 2D context, already scaled to devicePixelRatio. Draw in CSS pixels. */
  ctx: CanvasRenderingContext2D;
  /** Canvas size in CSS pixels when the run starts (see `onResize` for later sizes). */
  width: number;
  height: number;
  /**
   * The day's random input ("" when the day has no generator), with `\n` line
   * endings. `needsInput` choices run on it. The real input never reaches the site.
   */
  input: string;
  part: Part;
  /**
   * The part's solution shown in the code panel: undefined for the main one
   * (`day2-2-aleix.ts`), or the alternative's name (`day2-2-arnau.ts` is "arnau").
   */
  variant?: string;
  /** Aborted whenever the run is replaced (new part, option, Restart...). */
  signal: AbortSignal;
  /**
   * Called every time the canvas changes size, with the new size in CSS
   * pixels. The canvas has already been resized (and cleared); `ctx` is the
   * same context, rescaled. A playing timeline is redrawn right after, so a
   * timeline visualization only has to recompute its layout here.
   * Visualizations that never register a handler are re-run on resize instead.
   */
  onResize(handler: (size: { width: number; height: number }) => void): void;
  /**
   * Called when the site switches between light and dark. The canvas's CSS
   * variables (`--accent`, `--surface`...) already have the new values: read
   * them again here. A timeline is redrawn right after, as on resize.
   * Visualizations that never register a handler are re-run instead.
   */
  onThemeChange(handler: () => void): void;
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
  /**
   * Plays one of the stage's sounds right now. Timelines should list their
   * sounds in `Timeline.cues` instead, which follow pause, seeking and speed.
   */
  sound(name: SoundName, options?: SoundOptions): void;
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
  /**
   * Sounds to play while the timeline plays: each fires once when playback
   * crosses its `at`. Seeking and scrubbing are silent.
   */
  cues?: readonly SoundCue[];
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
  /**
   * Text shown in the select. A `needsInput` choice can use a function of the
   * full input it is offered with and the part shown, to name and describe it
   * (e.g. `${input.name} · 2,001 numbers`). A choice whose text depends on
   * the part alone (each part's own sample) gives one per part.
   */
  label: string | Readonly<Record<Part, string>> | ((input: FullInput, part: Part) => string);
  /**
   * The choice runs on `ctx.input`, the day's random input. It is only
   * offered when the day has a generator.
   */
  needsInput?: boolean;
}

export interface OfferedChoice {
  value: string;
  label: string;
  needsInput: boolean;
}

/** An option as the UI renders it: only offerable choices, labels resolved. */
export interface OfferedOption {
  id: string;
  label: string;
  choices: OfferedChoice[];
}

/**
 * Drops the choices that need the full input when there is none (and options
 * left empty), and resolves the labels that depend on it and on the part shown.
 */
export function availableOptions(options: readonly VizOption[], input: FullInput | undefined, part: Part = 1): OfferedOption[] {
  return options
    .map((option) => ({
      id: option.id,
      label: option.label,
      choices: option.choices
        .filter((c) => input !== undefined || !c.needsInput)
        .map((c) => ({
          value: c.value,
          label: typeof c.label === "function" ? (input ? c.label(input, part) : c.value) : typeof c.label === "string" ? c.label : c.label[part],
          needsInput: Boolean(c.needsInput),
        })),
    }))
    .filter((option) => option.choices.length > 0);
}

/** Whether the chosen values include a choice that runs on the full input. */
export function usesInput(offered: readonly OfferedOption[], values: Readonly<Record<string, string>>): boolean {
  return offered.some((o) => o.choices.some((c) => c.needsInput && c.value === values[o.id]));
}

/**
 * First choice of every option; with `preferInput`, the first choice that runs
 * on the full input wherever there is one (e.g. a link with a seed).
 */
export function defaultOptions(
  options: readonly { id: string; choices: readonly { value: string; needsInput?: boolean }[] }[],
  preferInput = false,
): Record<string, string> {
  return Object.fromEntries(
    options
      .filter((o) => o.choices.length > 0)
      .map((o) => [o.id, (o.choices.find((c) => preferInput && c.needsInput) ?? o.choices[0]!).value]),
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
