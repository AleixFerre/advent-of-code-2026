/**
 * Binds the home page's live preview: runs a day's visualization muted and
 * without controls, loops it (alternating parts when it has both, or the part
 * whose description is hovered), pauses it
 * while it's off screen and only shows the last frame to people who prefer
 * reduced motion. Holds no business rules.
 */
import type { InputService } from "../application/inputs";
import type { Playback, PlaybackState } from "../application/playback";
import type { StatusReporter } from "../application/ports";
import type { Part } from "../domain/day";
import type { VisualizationRunner } from "../application/visualization-runner";
import { randomInput } from "../domain/input";
import { newSeed } from "../domain/random";
import { availableOptions, defaultOptions } from "../domain/visualization";

export interface PreviewDeps {
  inputs: InputService;
  createPreviewServices(
    day: number,
    canvas: HTMLCanvasElement,
    status: StatusReporter,
  ): Promise<{ runner: VisualizationRunner; playback: Playback }>;
}

/** Milliseconds the last frame stays up before the preview loops. */
const HOLD = 2500;
/** Milliseconds the finished part takes to fade out, and the next one to fade in. */
const FADE_OUT = 350;
const FADE_IN = 700;

const finished = (s: PlaybackState) => s.loaded && !s.playing && s.duration > 0 && s.time >= s.duration;

/**
 * Mounts the preview in `root`. Aborting `signal` (the page is left) stops it
 * for good and drops the listeners it put on the window.
 */
export async function mountPreview(root: HTMLElement, { inputs, createPreviewServices }: PreviewDeps, signal: AbortSignal) {
  const day = Number(root.dataset.day);
  const canvas = root.querySelector<HTMLCanvasElement>("canvas")!;
  const fill = root.querySelector<HTMLElement>("[data-fill]")!;
  /** Each part's description, beside the canvas. */
  const problemEls = [...root.querySelectorAll<HTMLElement>("[data-problem]")];
  /** The solution file each part plays: its winner's (see `VizContext.variant`). */
  const variants: Partial<Record<string, string>> = JSON.parse(root.dataset.variants || "{}");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

  // No status line: the canvas alone shows the run (errors still reach the console).
  const { runner, playback } = await createPreviewServices(day, canvas, () => {});
  const parts = runner.parts;
  if (parts.length === 0 || signal.aborted) return;
  // Plays each option's first choice; a random input in case that one needs it.
  const generator = await inputs.generator(day);
  if (signal.aborted) return;
  const random = generator && randomInput(generator, newSeed(Math.random));
  const options = defaultOptions(availableOptions(runner.options, random));
  const input = random?.text ?? "";

  let index = 0;
  let visible = true;
  let hold: ReturnType<typeof setTimeout> | undefined;
  /** A fade between parts is under way: the finished one mustn't schedule another. */
  let switching = false;
  /** Bumped by every switch, so an older one that's still fading gives way. */
  let switches = 0;
  /** The part whose description is hovered: it replays instead of moving on. */
  let pinned: Part | undefined;
  /** The index on screen, or being faded to. */
  let destination = 0;

  async function run() {
    if (signal.aborted) return;
    const part = parts[index]!;
    for (const el of problemEls) el.classList.toggle("playing", el.dataset.problem === String(part));
    await runner.run({ input, part, variant: variants[part] || undefined, options });
    if (reduced) {
      playback.pause();
      playback.seek(playback.state().length);
    } else if (!visible) {
      playback.pause();
    }
  }

  playback.subscribe((s) => {
    const share = s.length > 0 ? s.position / s.length : 0;
    fill.style.transform = `scaleX(${share})`;

    if (!reduced && finished(s) && hold === undefined && !switching && !signal.aborted) {
      hold = setTimeout(() => {
        hold = undefined;
        // A hovered description keeps its part on screen; otherwise the next part comes up.
        const target = pinned !== undefined ? parts.indexOf(pinned) : (index + 1) % parts.length;
        void show(target);
      }, HOLD);
    }
  });

  /** Fades the current part out and the part at `target` in. */
  async function show(target: number) {
    clearTimeout(hold);
    hold = undefined;
    const id = ++switches;
    switching = true;
    destination = target;
    const motion = reduced ? 0 : 1;
    // From wherever an interrupted switch left it, so the canvas doesn't flash back in.
    const out = canvas.animate([{ opacity: getComputedStyle(canvas).opacity }, { opacity: 0 }], {
      duration: FADE_OUT * motion,
      easing: "ease-in",
      fill: "forwards",
    });
    await out.finished.catch(() => {});
    // A newer switch started meanwhile: its own fade out has taken over.
    if (id !== switches) return out.cancel();
    index = target;
    await run();
    if (id !== switches) return out.cancel();
    canvas.animate([{ opacity: 0 }, { opacity: 1 }], { duration: FADE_IN * motion, easing: "ease-out" });
    // The fade in has taken over from the held fade out, so it can go.
    out.cancel();
    switching = false;
  }

  // Pointing at a part's description plays that part, and keeps replaying it
  // until the pointer leaves; then the preview goes back to alternating.
  for (const el of problemEls) {
    const part = Number(el.dataset.problem) as Part;
    if (!parts.includes(part)) continue;
    el.addEventListener("pointerenter", () => {
      pinned = part;
      const target = parts.indexOf(part);
      // Already showing it, or fading to it: nothing to restart.
      if (target !== destination) void show(target);
    });
    el.addEventListener("pointerleave", () => {
      if (pinned === part) pinned = undefined;
    });
  }

  // Nothing to animate while nobody can see it.
  const sight = new IntersectionObserver(([entry]) => {
    visible = entry?.isIntersecting ?? true;
    const s = playback.state();
    if (!visible) playback.pause();
    else if (!reduced && s.loaded && !finished(s)) playback.play();
  });
  sight.observe(canvas);

  // The first callback starts the preview; later ones refit it without restarting.
  let lastSize = "";
  const sizes = new ResizeObserver(() => {
    const { width, height } = canvas.getBoundingClientRect();
    const size = `${Math.round(width)}x${Math.round(height)}`;
    if (size === lastSize) return;
    const first = lastSize === "";
    lastSize = size;
    if (first) void run();
    else runner.resize();
  });
  sizes.observe(canvas);

  // Light/dark switch (see `theme.ts`): recolour the preview where it is.
  document.addEventListener("themechange", () => runner.restyle(), { signal });

  const stop = () => {
    clearTimeout(hold);
    hold = undefined;
    runner.stop();
  };
  window.addEventListener("pagehide", stop, { signal });
  // Coming back with the back button restores the page from cache, stopped.
  window.addEventListener(
    "pageshow",
    (event) => {
      if (event.persisted) void run();
    },
    { signal },
  );
  signal.addEventListener(
    "abort",
    () => {
      sight.disconnect();
      sizes.disconnect();
      stop();
    },
    { once: true },
  );
}
