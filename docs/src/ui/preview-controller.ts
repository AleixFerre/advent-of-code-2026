/**
 * Binds the home page's live preview: runs a day's visualization muted and
 * without controls, loops it (alternating parts when it has both), pauses it
 * while it's off screen and only shows the last frame to people who prefer
 * reduced motion. Holds no business rules.
 */
import type { InputService } from "../application/inputs";
import type { Playback, PlaybackState } from "../application/playback";
import type { StatusReporter } from "../application/ports";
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

export async function mountPreview(root: HTMLElement, { inputs, createPreviewServices }: PreviewDeps) {
  const day = Number(root.dataset.day);
  const canvas = root.querySelector<HTMLCanvasElement>("canvas")!;
  const partEl = root.querySelector<HTMLElement>("[data-part]")!;
  const chapterEl = root.querySelector<HTMLElement>("[data-chapter]")!;
  const statusEl = root.querySelector<HTMLElement>("[data-status]")!;
  const fill = root.querySelector<HTMLElement>("[data-fill]")!;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

  const { runner, playback } = await createPreviewServices(day, canvas, (text) => {
    if (statusEl.textContent !== text) statusEl.textContent = text;
  });
  const parts = runner.parts;
  if (parts.length === 0) return;
  // Plays each option's first choice; a random input in case that one needs it.
  const generator = await inputs.generator(day);
  const random = generator && randomInput(generator, newSeed(Math.random));
  const options = defaultOptions(availableOptions(runner.options, random));
  const input = random?.text ?? "";

  let index = 0;
  let visible = true;
  let hold: ReturnType<typeof setTimeout> | undefined;

  async function run() {
    partEl.textContent = `Part ${parts[index]}`;
    await runner.run({ input, part: parts[index]!, options });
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
    const chapter = s.chapters[s.chapter]?.label ?? "";
    if (chapterEl.textContent !== chapter) chapterEl.textContent = chapter;
    chapterEl.hidden = chapter === "";

    if (!reduced && finished(s) && hold === undefined) {
      hold = setTimeout(() => void next(), HOLD);
    }
  });

  /** Fades the finished part out and the next one in. */
  async function next() {
    const out = canvas.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: FADE_OUT,
      easing: "ease-in",
      fill: "forwards",
    });
    await out.finished.catch(() => {});
    index = (index + 1) % parts.length;
    await run();
    canvas.animate([{ opacity: 0 }, { opacity: 1 }], { duration: FADE_IN, easing: "ease-out" });
    partEl.animate([{ opacity: 0 }, { opacity: 1 }], { duration: FADE_IN, easing: "ease-out" });
    // The fade in has taken over from the held fade out, so it can go.
    out.cancel();
    hold = undefined;
  }

  // Nothing to animate while nobody can see it.
  new IntersectionObserver(([entry]) => {
    visible = entry?.isIntersecting ?? true;
    const s = playback.state();
    if (!visible) playback.pause();
    else if (!reduced && s.loaded && !finished(s)) playback.play();
  }).observe(canvas);

  // The first callback starts the preview; later ones refit it without restarting.
  let lastSize = "";
  new ResizeObserver(() => {
    const { width, height } = canvas.getBoundingClientRect();
    const size = `${Math.round(width)}x${Math.round(height)}`;
    if (size === lastSize) return;
    const first = lastSize === "";
    lastSize = size;
    if (first) void run();
    else runner.resize();
  }).observe(canvas);

  window.addEventListener("pagehide", () => {
    clearTimeout(hold);
    hold = undefined;
    runner.stop();
  });
  // Coming back with the back button restores the page from cache, stopped.
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) void run();
  });
}
