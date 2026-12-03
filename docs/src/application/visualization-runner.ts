/**
 * Run lifecycle of a day's visualization: every run gets a fresh surface and
 * `VizContext`, and replacing a run aborts the previous one and calls its cleanup.
 * A resize keeps the run going: the surface is refitted and the run told.
 */
import { normalizeInput, PARTS, type Part } from "../domain/day";
import {
  defaultOptions,
  type Cleanup,
  type DayVisualization,
  type VizContext,
  type VizOption,
} from "../domain/visualization";
import type { Playback } from "./playback";
import type { DrawingSurface, FrameScheduler, SoundPlayer, StatusReporter } from "./ports";

export interface RunnerDeps {
  day: number;
  visualization: DayVisualization | undefined;
  surface: DrawingSurface;
  frames: FrameScheduler;
  status: StatusReporter;
  playback: Playback;
  sound: SoundPlayer;
}

export interface RunRequest {
  input: string;
  part: Part;
  /** The alternative solution selected for the part, if any (see `VizContext.variant`). */
  variant?: string;
  /** Chosen option values; missing ones fall back to each option's default. */
  options?: Readonly<Record<string, string>>;
}

export interface VisualizationRunner {
  /** Options the day's visualization declares (rendered as selects by the UI). */
  readonly options: readonly VizOption[];
  /** Parts the day's visualization can show (none when the day has no visualization). */
  readonly parts: readonly Part[];
  /** Stops the current run, if any, and starts a new one. */
  run(request: RunRequest): Promise<void>;
  /** Aborts the current run and calls its cleanup. */
  stop(): void;
  /**
   * Fits the surface to its new size and lets the current run adapt to it
   * without restarting (re-runs visualizations that don't handle resizes).
   */
  resize(): void;
  /**
   * Lets the current run take the new theme's colours without restarting
   * (re-runs visualizations that don't handle theme changes).
   */
  restyle(): void;
}

export function createVisualizationRunner(deps: RunnerDeps): VisualizationRunner {
  const { day, visualization, surface, frames, status, playback, sound } = deps;
  const options = visualization?.options ?? [];
  const parts = visualization ? (visualization.parts ?? PARTS) : [];
  let controller: AbortController | undefined;
  let cleanup: Cleanup | void;
  /** Last request run, to re-run it on resize when the visualization can't adapt. */
  let current: RunRequest | undefined;
  /** Message shown instead of a run, redrawn on resize. */
  let message: string | undefined;
  let resizeHandlers: ((size: { width: number; height: number }) => void)[] = [];
  let themeHandlers: (() => void)[] = [];

  function stop() {
    controller?.abort();
    controller = undefined;
    cleanup?.();
    cleanup = undefined;
    resizeHandlers = [];
    themeHandlers = [];
  }

  function restyle() {
    if (message !== undefined) return surface.showMessage(message);
    if (!controller || !current) return;
    if (themeHandlers.length === 0) {
      void run(current);
      return;
    }
    try {
      for (const handler of themeHandlers) handler();
      playback.redraw();
    } catch (error) {
      console.error(error);
      status(`Error: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  function resize() {
    if (message !== undefined) return surface.showMessage(message);
    if (!controller || !current) return;
    if (resizeHandlers.length === 0) {
      void run(current);
      return;
    }
    const { width, height } = surface.prepare();
    try {
      for (const handler of resizeHandlers) handler({ width, height });
      playback.redraw();
    } catch (error) {
      console.error(error);
      status(`Error: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /** Why this request can't run, if it can't. */
  function blocker({ part }: RunRequest): string | undefined {
    if (!visualization) return `Day ${day} has no visualization yet`;
    if (visualization.parts && !visualization.parts.includes(part)) {
      return `Part ${part} has no visualization`;
    }
    // An empty input is not a blocker: builds never have the full input, and
    // the visualization decides what to show then (e.g. its bundled sample).
    return undefined;
  }

  function loop(signal: AbortSignal, frame: (time: number, dt: number) => boolean | void) {
    let last: number | undefined;
    const tick = (time: number) => {
      if (signal.aborted) return;
      const dt = last === undefined ? 0 : time - last;
      last = time;
      if (frame(time, dt) === false) return;
      frames(tick);
    };
    frames(tick);
  }

  async function run(request: RunRequest) {
    stop();
    status("");
    current = request;

    message = blocker(request);
    if (message !== undefined || !visualization) {
      surface.showMessage(message ?? "");
      return;
    }

    const ac = new AbortController();
    controller = ac;

    const context: VizContext = {
      ...surface.prepare(),
      input: normalizeInput(request.input),
      part: request.part,
      variant: request.variant,
      signal: ac.signal,
      onResize(handler) {
        if (!ac.signal.aborted) resizeHandlers.push(handler);
      },
      onThemeChange(handler) {
        if (!ac.signal.aborted) themeHandlers.push(handler);
      },
      loop: (frame) => loop(ac.signal, frame),
      status(text) {
        if (!ac.signal.aborted) status(text);
      },
      options: { ...defaultOptions(options), ...request.options },
      play(timeline) {
        if (!ac.signal.aborted) playback.load(timeline, ac.signal);
      },
      sound(name, soundOptions) {
        if (!ac.signal.aborted) sound.play(name, soundOptions);
      },
    };

    try {
      const result = await visualization.run(context);
      if (ac.signal.aborted) result?.();
      else cleanup = result;
    } catch (error) {
      if (ac.signal.aborted) return;
      console.error(error);
      status(`Error: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  return { options, parts, run, stop, resize, restyle };
}
