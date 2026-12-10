/**
 * Binds the stage's DOM (part toggle, options, buttons,
 * chaptered player, volume, code panel, resizes) to the input service, the
 * visualization runner, the playback and the sound player. Holds no business rules.
 */
import type { InputService } from "../application/inputs";
import { MAX_SPEED, MIN_SPEED, type Playback, type PlaybackState } from "../application/playback";
import type { SoundPlayer, StatusReporter } from "../application/ports";
import type { VisualizationRunner } from "../application/visualization-runner";
import type { Part } from "../domain/day";
import { PANEL_TABS, type PanelTab } from "../domain/day-view";
import { randomInput } from "../domain/input";
import { newSeed, parseSeed, type Seed } from "../domain/random";
import { availableOptions, defaultOptions, usesInput, type OfferedOption } from "../domain/visualization";
import { dayUrl } from "./routes";

export interface StageDeps {
  inputs: InputService;
  createStageServices(
    day: number,
    canvas: HTMLCanvasElement,
    status: StatusReporter,
  ): Promise<{ runner: VisualizationRunner; playback: Playback; sound: SoundPlayer }>;
}

function isTyping(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && Boolean(target.closest("input, select, [contenteditable]"));
}

/** Renders one labelled `<select>` per option and reports changes. */
function renderOptions(
  container: HTMLElement,
  options: readonly OfferedOption[],
  values: Record<string, string>,
  onChange: () => void,
) {
  const selects = options.map((option) => {
    const select = document.createElement("select");
    for (const choice of option.choices) {
      select.append(new Option(choice.label, choice.value, false, choice.value === values[option.id]));
    }
    select.addEventListener("change", () => {
      values[option.id] = select.value;
      onChange();
    });
    return select;
  });
  container.replaceChildren(
    ...options.map((option, i) => {
      const label = document.createElement("label");
      label.append(`${option.label} `, selects[i]!);
      return label;
    }),
  );
  container.hidden = options.length === 0;

  // Customizable selects size to the chosen option; pin each one to its
  // widest choice so switching never shifts the layout. Re-measured once the
  // web fonts are in, since they change the text widths.
  const pin = () => selects.forEach(pinWidth);
  pin();
  document.fonts?.ready.then(pin);
}

/** Fixes a select's width to the widest of its choices. */
function pinWidth(select: HTMLSelectElement) {
  const chosen = select.selectedIndex;
  select.style.width = "";
  let widest = 0;
  for (let i = 0; i < select.options.length; i++) {
    select.selectedIndex = i;
    widest = Math.max(widest, select.getBoundingClientRect().width);
  }
  select.selectedIndex = chosen;
  if (widest > 0) select.style.width = `${Math.ceil(widest)}px`;
}

const formatSpeed = (speed: number) => `${speed < 10 ? speed.toFixed(2) : Math.round(speed)}×`;

/** Draws the seek bar as one segment per chapter (a single unnamed one when there are none). */
function renderSegments(container: HTMLElement, state: PlaybackState) {
  const spans = state.chapters.length > 0 ? state.chapters : [{ label: "", start: 0, end: state.length }];
  container.replaceChildren(
    ...spans.map((chapter) => {
      const segment = document.createElement("div");
      segment.className = "segment";
      segment.style.flex = `${Math.max(chapter.end - chapter.start, 1e-6)} 1 0`;
      const bar = document.createElement("div");
      bar.className = "bar";
      const fill = document.createElement("div");
      fill.className = "fill";
      bar.append(fill);
      segment.append(bar);
      if (chapter.label) {
        const label = document.createElement("span");
        label.className = "label";
        label.textContent = chapter.label;
        segment.append(label);
      }
      return segment;
    }),
  );
  return spans;
}

/** Wires play/pause, chapter jumps, the chaptered seek bar and the (log-scale) speed slider. */
function bindTransport(root: HTMLElement, playback: Playback, signal: AbortSignal) {
  const chaptersEl = root.querySelector<HTMLElement>("[data-chapters]")!;
  const segmentsEl = root.querySelector<HTMLElement>("[data-segments]")!;
  const thumb = root.querySelector<HTMLElement>("[data-thumb]")!;
  const seek = root.querySelector<HTMLInputElement>("[data-seek]")!;
  const playButton = root.querySelector<HTMLButtonElement>("[data-play]")!;
  const prevButton = root.querySelector<HTMLButtonElement>("[data-prev]")!;
  const nextButton = root.querySelector<HTMLButtonElement>("[data-next]")!;
  const chapterLabel = root.querySelector<HTMLElement>("[data-chapter-label]")!;
  const chapterSep = root.querySelector<HTMLElement>("[data-chapter-sep]")!;
  const speed = root.querySelector<HTMLInputElement>("[data-speed]")!;
  const speedLabel = root.querySelector<HTMLElement>("[data-speed-label]")!;
  const auto = root.querySelector<HTMLInputElement>("[data-auto]")!;
  const autoWrap = root.querySelector<HTMLElement>("[data-auto-wrap]")!;
  const timelineOnly = [...root.querySelectorAll<HTMLElement>("[data-needs-timeline]")];

  speed.min = String(Math.log2(MIN_SPEED));
  speed.max = String(Math.log2(MAX_SPEED));
  speed.setAttribute("aria-label", "Speed");

  playButton.addEventListener("click", () => playback.toggle());
  prevButton.addEventListener("click", () => playback.previousChapter());
  nextButton.addEventListener("click", () => playback.nextChapter());

  let resumeAfterScrub = false;
  seek.addEventListener("pointerdown", () => {
    resumeAfterScrub = playback.state().playing;
    playback.pause();
  });
  seek.addEventListener("input", () => playback.seek(Number(seek.value)));
  seek.addEventListener("change", () => {
    if (resumeAfterScrub) playback.play();
    resumeAfterScrub = false;
  });

  // Grows only the chapter under the pointer. The (invisible) seek input sits
  // on top of the segments, so the pointer is matched against their boxes;
  // a pointer in the gap between two goes to the nearest one.
  const hoverAt = (x: number | undefined) => {
    const segments = [...segmentsEl.children] as HTMLElement[];
    let hovered: HTMLElement | undefined;
    if (x !== undefined) {
      let best = Infinity;
      for (const segment of segments) {
        const { left, right } = segment.getBoundingClientRect();
        const distance = x < left ? left - x : x > right ? x - right : 0;
        if (distance < best) [best, hovered] = [distance, segment];
      }
    }
    for (const segment of segments) segment.classList.toggle("hovered", segment === hovered);
  };
  seek.addEventListener("pointermove", (event) => hoverAt(event.clientX));
  seek.addEventListener("pointerleave", () => hoverAt(undefined));

  speed.addEventListener("input", () => playback.setSpeed(2 ** Number(speed.value)));
  auto.addEventListener("change", () => playback.setAutoSpeed(auto.checked));

  document.addEventListener(
    "keydown",
    (event) => {
      if (event.key !== " " || isTyping(event.target) || !playback.state().loaded) return;
      event.preventDefault();
      playback.toggle();
    },
    { signal },
  );

  let segmentsKey = "";
  let spans: { start: number; end: number }[] = [];

  playback.subscribe((state: PlaybackState) => {
    chaptersEl.hidden = !state.loaded;
    for (const el of timelineOnly) el.hidden = !state.loaded;
    autoWrap.hidden = !state.loaded || !state.hasAutoSpeed;
    const chapter = state.chapters[state.chapter];
    chapterLabel.textContent = state.loaded && chapter ? chapter.label : "";
    chapterSep.hidden = !chapterLabel.textContent;
    if (!state.loaded) return;

    const key = JSON.stringify([state.length, state.chapters]);
    if (key !== segmentsKey) {
      segmentsKey = key;
      spans = renderSegments(segmentsEl, state);
    }
    const segments = segmentsEl.children;
    spans.forEach((span, i) => {
      const segment = segments[i] as HTMLElement;
      const fill = segment.querySelector<HTMLElement>(".fill")!;
      const p = Math.min(1, Math.max(0, (state.position - span.start) / (span.end - span.start || 1)));
      fill.style.width = `${p * 100}%`;
      segment.classList.toggle("current", spans.length > 1 && i === state.chapter);
    });
    thumb.style.left = `${(state.position / (state.length || 1)) * 100}%`;

    playButton.toggleAttribute("data-playing", state.playing);
    playButton.setAttribute("aria-label", state.playing ? "Pause" : "Play");
    prevButton.disabled = nextButton.disabled = state.chapters.length === 0;
    seek.max = String(state.length);
    seek.value = String(state.position);
    seek.setAttribute(
      "aria-valuetext",
      `${chapter ? `${chapter.label}, ` : ""}${Math.round((state.position / (state.length || 1)) * 100)}%`,
    );
    speed.value = String(Math.log2(state.speed));
    const min = Number(speed.min);
    speed.style.setProperty("--p", String((Math.log2(state.speed) - min) / (Number(speed.max) - min)));
    speedLabel.textContent = formatSpeed(state.speed);
    auto.checked = state.autoSpeed;
  });
}

/** Fastest the variables refresh while playing (ms), so fast playback stays readable. */
const VARS_INTERVAL = 100;

/**
 * Lists a trace's variables as chips that hold still: each one is created
 * once per run, keeps the width of the longest value it has shown, and stays
 * (dimmed) when its variable drops out of the trace, so changing values never
 * reflow the list.
 */
function createVarList(varsEl: HTMLElement, list: HTMLElement) {
  const chips = new Map<string, { chip: HTMLElement; value: HTMLElement; width: number }>();

  return {
    reset() {
      chips.clear();
      list.replaceChildren();
      varsEl.hidden = true;
    },

    show(vars: Readonly<Record<string, string | number>>) {
      for (const [name, raw] of Object.entries(vars)) {
        let entry = chips.get(name);
        if (!entry) {
          const chip = document.createElement("span");
          const value = document.createElement("strong");
          chip.append(`${name} = `, value);
          list.append(chip);
          entry = { chip, value, width: 0 };
          chips.set(name, entry);
        }
        const text = String(raw);
        if (entry.value.textContent !== text) entry.value.textContent = text;
        if (text.length > entry.width) {
          entry.width = text.length;
          entry.value.style.minWidth = `${text.length}ch`;
        }
        entry.chip.classList.remove("stale");
      }
      for (const [name, { chip }] of chips) {
        if (!(name in vars)) chip.classList.add("stale");
      }
      varsEl.hidden = chips.size === 0;
    },
  };
}

/** Lines kept visible above and below the active one when the code scrolls to it. */
const LINE_MARGIN = 3;

/**
 * Scrolls the code panel (and only it: `scrollIntoView` would also move the
 * page) so `line` is in view, with a few lines of context around it.
 */
function revealLine(line: HTMLElement) {
  const body = line.closest<HTMLElement>(".code-body");
  if (!body || body.scrollHeight <= body.clientHeight) return;
  const margin = line.offsetHeight * LINE_MARGIN;
  const top = line.getBoundingClientRect().top - body.getBoundingClientRect().top + body.scrollTop;
  if (top - margin >= body.scrollTop && top + line.offsetHeight + margin <= body.scrollTop + body.clientHeight) return;
  // Out of view: centre it.
  body.scrollTo({ top: top - (body.clientHeight - line.offsetHeight) / 2, behavior: "smooth" });
}

/** The solution file shown in the code panel: a part, and the alternative picked for it ("" is the main one). */
interface CodeView {
  part: Part;
  variant: string;
}

/** Highlights the line the visualization says is running, and lists its variables. */
function bindCode(root: HTMLElement, playback: Playback, getView: () => CodeView) {
  const varList = createVarList(
    root.querySelector<HTMLElement>("[data-vars]")!,
    root.querySelector<HTMLElement>("[data-var-list]")!,
  );
  const lineCache = new Map<string, HTMLElement | undefined>();
  let active: HTMLElement | undefined;
  let lastKey = "";
  /** Run the chips belong to: a new part or a new timeline starts them over. */
  let lastRun = "";
  let lastVarsAt = 0;
  let pendingVars: Readonly<Record<string, string | number>> = {};
  let timer: ReturnType<typeof setTimeout> | undefined;

  // The panel can shrink after a line is revealed (the variables show up
  // under it) or appear (a part switch): keep the active line in view.
  const bodies = new ResizeObserver(() => {
    if (active) revealLine(active);
  });
  for (const body of root.querySelectorAll<HTMLElement>(".code-body")) bodies.observe(body);

  const flushVars = () => {
    clearTimeout(timer);
    timer = undefined;
    lastVarsAt = performance.now();
    varList.show(pendingVars);
  };

  function findLine({ part, variant }: CodeView, text: string): HTMLElement | undefined {
    const key = `${part}:${variant}:${text}`;
    if (!lineCache.has(key)) {
      const body = `[data-code-part="${part}"][data-code-variant="${variant}"]`;
      const lines = root.querySelectorAll<HTMLElement>(`${body} .line`);
      lineCache.set(key, [...lines].find((line) => line.textContent?.includes(text)));
    }
    return lineCache.get(key);
  }

  playback.subscribe((state) => {
    const view = getView();
    const trace = state.loaded ? state.trace : undefined;
    const key = JSON.stringify([view, trace]);
    if (key === lastKey) return;
    lastKey = key;

    const line = trace ? findLine(view, trace.line) : undefined;
    if (line !== active) {
      active?.classList.remove("active");
      line?.classList.add("active");
      active = line;
      if (line) revealLine(line);
    }

    const run = state.loaded ? `${view.part}:${view.variant}` : "";
    if (run !== lastRun) {
      lastRun = run;
      clearTimeout(timer);
      timer = undefined;
      varList.reset();
    }

    // While playing, at most one refresh per interval (always ending on the
    // latest values); paused or scrubbing, right away.
    pendingVars = trace?.vars ?? {};
    const wait = VARS_INTERVAL - (performance.now() - lastVarsAt);
    if (!state.playing || wait <= 0) flushVars();
    else timer ??= setTimeout(flushVars, wait);
  });
}

const VOLUME_KEY = "aoc:volume";
const MUTED_KEY = "aoc:muted";
const DEFAULT_VOLUME = 0.6;

/**
 * Wires the mute button (also <kbd>M</kbd>) and the volume slider. Both are
 * remembered. While muted the slider shows 0; unmuting brings the volume back.
 *
 * Until the browser allows audio (a fresh load needs a click or key press),
 * the button pulses as a hint; the gesture that turns sound on never mutes.
 */
function bindVolume(root: HTMLElement, sound: SoundPlayer, signal: AbortSignal) {
  const button = root.querySelector<HTMLButtonElement>("[data-mute]")!;
  const slider = root.querySelector<HTMLInputElement>("[data-volume]")!;
  let volume = DEFAULT_VOLUME;
  let muted = false;
  // Audio unlocks while the gesture is being dispatched; noted a task later so
  // the click or key press that unlocked it can still tell it did.
  let unlocked = sound.isUnlocked();
  let pressedWhileLocked = false;
  try {
    const saved = localStorage.getItem(VOLUME_KEY);
    if (saved !== null && Number.isFinite(Number(saved))) volume = Math.min(1, Math.max(0, Number(saved)));
    muted = localStorage.getItem(MUTED_KEY) === "1";
  } catch {
    /* storage unavailable: defaults */
  }

  const apply = (remember = true) => {
    sound.setVolume(volume);
    sound.setMuted(muted);
    const silent = muted || volume === 0;
    const shown = muted ? 0 : volume;
    slider.value = String(shown);
    slider.style.setProperty("--p", String(shown));
    slider.setAttribute("aria-valuetext", silent ? "Muted" : `${Math.round(volume * 100)}%`);
    button.toggleAttribute("data-muted", silent);
    button.toggleAttribute("data-quiet", !silent && volume < 0.5);
    const locked = !unlocked && !silent;
    button.toggleAttribute("data-locked", locked);
    button.setAttribute("aria-label", locked ? "Turn sound on" : silent ? "Unmute" : "Mute");
    button.title = locked ? "Sound starts with your first click or key press" : silent ? "Unmute (M)" : "Mute (M)";
    if (!remember) return;
    try {
      localStorage.setItem(VOLUME_KEY, String(volume));
      localStorage.setItem(MUTED_KEY, muted ? "1" : "0");
    } catch {
      /* storage unavailable: just not remembered */
    }
  };

  const toggle = () => {
    // This press is what turned the sound on: that's what was wanted, not muting.
    const unlocking = pressedWhileLocked || !unlocked;
    pressedWhileLocked = false;
    if (unlocking && !muted && volume > 0) return;
    if (muted || volume === 0) {
      muted = false;
      if (volume === 0) volume = DEFAULT_VOLUME;
    } else {
      muted = true;
    }
    apply();
  };

  button.addEventListener("pointerdown", () => (pressedWhileLocked = !unlocked));
  button.addEventListener("click", toggle);
  sound.onUnlock(() =>
    setTimeout(() => {
      unlocked = true;
      apply(false);
    }),
  );
  slider.addEventListener("input", () => {
    volume = Number(slider.value);
    muted = false;
    apply();
  });
  // A coin on release, to hear the new level.
  slider.addEventListener("change", () => sound.play("coin", { gain: 0.8 }));
  document.addEventListener(
    "keydown",
    (event) => {
      if (event.key.toLowerCase() !== "m" || event.ctrlKey || event.metaKey || event.altKey) return;
      if (isTyping(event.target)) return;
      toggle();
    },
    { signal },
  );
  apply(false);
}

const CODE_WIDTH_KEY = "aoc:code-width";
const MIN_CODE_WIDTH = 300;
/** Share of the viewport width the code panel may take; mirrors the clamp on `.stage`'s grid columns (40vw). */
const MAX_CODE_SHARE = 0.4;

/**
 * Lets the splitter on the code panel's left edge resize it (drag, arrow keys,
 * double-click to reset). The width lives in `--code-width` and is remembered.
 */
function bindSplitter(root: HTMLElement) {
  const splitter = root.querySelector<HTMLElement>("[data-splitter]");
  const panel = root.querySelector<HTMLElement>(".code");
  if (!splitter || !panel) return;

  // Same order as CSS clamp(): the minimum wins when the viewport is too narrow.
  const maxWidth = () => Math.max(MIN_CODE_WIDTH, window.innerWidth * MAX_CODE_SHARE);
  const clamp = (width: number) => Math.round(Math.max(Math.min(width, maxWidth()), MIN_CODE_WIDTH));

  const sync = () => {
    const width = Math.round(panel.getBoundingClientRect().width);
    splitter.setAttribute("aria-valuemin", String(MIN_CODE_WIDTH));
    splitter.setAttribute("aria-valuemax", String(Math.round(maxWidth())));
    splitter.setAttribute("aria-valuenow", String(width));
  };

  const apply = (width: number | undefined, remember = true) => {
    if (width === undefined) root.style.removeProperty("--code-width");
    else root.style.setProperty("--code-width", `${clamp(width)}px`);
    sync();
    if (!remember) return;
    try {
      if (width === undefined) localStorage.removeItem(CODE_WIDTH_KEY);
      else localStorage.setItem(CODE_WIDTH_KEY, String(clamp(width)));
    } catch {
      /* storage unavailable: the width just won't be remembered */
    }
  };

  try {
    const saved = Number(localStorage.getItem(CODE_WIDTH_KEY));
    if (saved > 0) apply(saved, false);
  } catch {
    /* storage unavailable */
  }
  sync();
  new ResizeObserver(sync).observe(panel);

  // Distance between the pointer and the panel edge when the drag starts, so
  // the panel doesn't jump when grabbing the handle away from the border.
  let grabOffset = 0;
  splitter.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    event.preventDefault();
    grabOffset = panel.getBoundingClientRect().left - event.clientX;
    splitter.setPointerCapture(event.pointerId);
    splitter.toggleAttribute("data-dragging", true);
  });
  splitter.addEventListener("pointermove", (event) => {
    if (!splitter.hasPointerCapture(event.pointerId)) return;
    const width = root.getBoundingClientRect().right - (event.clientX + grabOffset);
    root.style.setProperty("--code-width", `${clamp(width)}px`);
  });
  const endDrag = (event: PointerEvent) => {
    if (!splitter.hasAttribute("data-dragging")) return;
    splitter.removeAttribute("data-dragging");
    if (splitter.hasPointerCapture(event.pointerId)) splitter.releasePointerCapture(event.pointerId);
    apply(panel.getBoundingClientRect().width);
  };
  splitter.addEventListener("pointerup", endDrag);
  splitter.addEventListener("pointercancel", endDrag);

  splitter.addEventListener("dblclick", () => apply(undefined));
  splitter.addEventListener("keydown", (event) => {
    const step = event.shiftKey ? 64 : 16;
    const width = panel.getBoundingClientRect().width;
    if (event.key === "ArrowLeft") apply(width + step);
    else if (event.key === "ArrowRight") apply(width - step);
    else if (event.key === "Home") apply(MIN_CODE_WIDTH);
    else if (event.key === "End") apply(Infinity);
    else return;
    event.preventDefault();
  });
}

const PANEL_TAB_KEY = "aoc:panel-tab";

const isPanelTab = (name: string | null | undefined): name is PanelTab => PANEL_TABS.includes(name as PanelTab);

/**
 * Switches the side panel between the code (with its variables) and the
 * review of the part. The tab picked is remembered across days, unless the
 * page's address names one. Returns the tab shown; `onPick` hears the clicks.
 */
function bindPanelTabs(root: HTMLElement, onPick: () => void): () => PanelTab {
  const tabs = [...root.querySelectorAll<HTMLButtonElement>("[data-panel-tab]")];
  const panels = [...root.querySelectorAll<HTMLElement>("[data-panel]")];
  let current: PanelTab = tabs.find((t) => t.getAttribute("aria-pressed") === "true")?.dataset.panelTab === "review" ? "review" : "code";

  const show = (name: string | null, remember = true) => {
    const tab = tabs.find((t) => t.dataset.panelTab === name && !t.disabled);
    if (!tab || !isPanelTab(name)) return;
    current = name;
    for (const t of tabs) t.setAttribute("aria-pressed", String(t === tab));
    for (const panel of panels) panel.hidden = panel.dataset.panel !== name;
    if (!remember) return;
    try {
      localStorage.setItem(PANEL_TAB_KEY, name);
    } catch {
      /* storage unavailable: the tab just won't be remembered */
    }
  };

  for (const tab of tabs) {
    tab.addEventListener("click", () => {
      show(tab.dataset.panelTab!);
      onPick();
    });
  }

  if (!isPanelTab(root.dataset.viewTab)) {
    try {
      show(localStorage.getItem(PANEL_TAB_KEY), false);
    } catch {
      /* storage unavailable */
    }
  }
  return () => current;
}

/**
 * Scrolls the review panel (and only it, like `revealLine`) so `entry` is at
 * its top; the first one brings its section's heading along.
 */
function revealReview(entry: HTMLElement) {
  const panel = entry.closest<HTMLElement>("[data-panel]");
  if (!panel || panel.hidden) return;
  const target = (!entry.previousElementSibling && entry.closest<HTMLElement>("section")) || entry;
  const top = target.getBoundingClientRect().top - panel.getBoundingClientRect().top + panel.scrollTop;
  panel.scrollTo({ top: Math.max(0, top - 16) });
}

/**
 * Binds the dice button that swaps the random input for a new one. Returns
 * `show(seed)`: shows the button with `seed` and mirrors it in the URL's
 * `?seed=`, or hides both when the run doesn't use the random input.
 */
function bindReroll(root: HTMLElement, reroll: () => void): (seed: Seed | undefined) => void {
  const button = root.querySelector<HTMLButtonElement>("[data-reroll]")!;
  const seedEl = root.querySelector<HTMLElement>("[data-seed]")!;
  button.addEventListener("click", reroll);

  return (seed) => {
    button.hidden = seed === undefined;
    if (seed !== undefined) {
      seedEl.textContent = seed;
      button.title = `Seed ${seed}. Click for another random input`;
    }
    const url = new URL(location.href);
    if (seed === undefined) url.searchParams.delete("seed");
    else url.searchParams.set("seed", seed);
    if (url.href !== location.href) history.replaceState(history.state, "", url);
  };
}

/**
 * Mounts the stage in `root`. Aborting `signal` (the page is left) stops the
 * run and drops the listeners it put on the document and the window.
 */
export async function mountStage(root: HTMLElement, { inputs, createStageServices }: StageDeps, signal: AbortSignal) {
  bindSplitter(root);
  const day = Number(root.dataset.day);
  const canvas = root.querySelector<HTMLCanvasElement>("canvas")!;
  const statusEl = root.querySelector<HTMLElement>("[data-status]")!;
  const partButtons = [...root.querySelectorAll<HTMLButtonElement>("[data-part]")];
  const runButton = root.querySelector<HTMLButtonElement>("[data-run]")!;
  const optionsEl = root.querySelector<HTMLElement>("[data-options]")!;

  const { runner, playback, sound } = await createStageServices(day, canvas, (text) => {
    if (statusEl.textContent !== text) statusEl.textContent = text;
  });
  if (signal.aborted) return runner.stop();
  signal.addEventListener("abort", () => runner.stop(), { once: true });
  // The page's address picks the part, the solution and the panel tab it opens on (see `domain/day-view.ts`).
  let part: Part = root.dataset.viewPart === "2" ? 2 : 1;
  /** The solution tab picked in each part ("" is the main file; a part without one opens on its first file). */
  const variants: Record<Part, string> = { 1: "", 2: "", ...JSON.parse(root.dataset.defaultVariants ?? "{}") };
  variants[part] = root.dataset.viewVariant ?? "";
  /** Whose solution was picked in each part, by the address or a click: named in the address and marked in the review. */
  const authors: Record<Part, string | undefined> = { 1: undefined, 2: undefined };
  authors[part] = root.dataset.viewAuthor;

  // The random input comes from a seed kept in the URL while it's in use, so
  // a link replays the same input. A link with a seed opens on that input.
  const generator = await inputs.generator(day);
  if (signal.aborted) return;
  const urlSeed = parseSeed(new URLSearchParams(location.search).get("seed"));
  let seed: Seed = urlSeed ?? newSeed(Math.random);
  let random = generator && randomInput(generator, seed);
  let offered = availableOptions(runner.options, random, part);
  const options = defaultOptions(offered, urlSeed !== undefined);

  const run = async () => {
    showSeed(usesInput(offered, options) ? seed : undefined);
    await runner.run({ input: random?.text ?? "", part, variant: variants[part] || undefined, options });
    // Starting a run hides the player's controls for a moment, so the canvas is
    // fitted while it is taller than it ends up. The size on screen is back to
    // what the resize observer last saw, so it never fires: refit here instead.
    const { width, height } = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) runner.resize();
  };

  const showSeed = bindReroll(root, () => {
    if (!generator) return;
    seed = newSeed(Math.random);
    random = randomInput(generator, seed);
    offered = availableOptions(runner.options, random, part);
    renderOptions(optionsEl, offered, options, run);
    run();
  });

  renderOptions(optionsEl, offered, options, run);
  bindTransport(root, playback, signal);
  bindVolume(root, sound, signal);
  bindCode(root, playback, () => ({ part, variant: variants[part] }));

  /** Shows the current part's authors, only the code of the solution picked in it, and the part's review. */
  const showCode = () => {
    for (const el of root.querySelectorAll<HTMLElement>("[data-review-author]")) {
      const current = el.dataset.reviewAuthor === authors[part] && el.closest<HTMLElement>("[data-review-part]")?.dataset.reviewPart === String(part);
      if (current) el.setAttribute("aria-current", "true");
      else el.removeAttribute("aria-current");
    }
    for (const el of root.querySelectorAll<HTMLElement>("[data-code-name]")) {
      el.hidden = el.dataset.codeName !== String(part);
    }
    for (const el of root.querySelectorAll<HTMLElement>("[data-code-part]")) {
      el.hidden = el.dataset.codePart !== String(part) || el.dataset.codeVariant !== variants[part];
    }
    for (const el of root.querySelectorAll<HTMLElement>("[data-review-part]")) {
      el.hidden = el.dataset.reviewPart !== String(part);
    }
  };

  /** Mirrors the part, the solution picked and the panel tab in the address, so a link reopens them. */
  const showAddress = () => {
    const path = dayUrl(day, { part, ...(authors[part] ? { author: authors[part] } : {}), tab: panelTab() });
    if (path !== location.pathname) history.replaceState(history.state, "", path + location.search + location.hash);
  };

  const panelTab = bindPanelTabs(root, showAddress);
  showCode();
  // A link to someone's review opens on it.
  if (authors[part] && panelTab() === "review") {
    const entry = root.querySelector<HTMLElement>(`[data-review-part="${part}"] [aria-current="true"]`);
    if (entry) revealReview(entry);
  }

  /** A part's solution avatars, in the code panel's order (the main one first). */
  const solutionTabs = (p: Part) => [...root.querySelectorAll<HTMLButtonElement>(`[data-code-name="${p}"] [data-variant]`)];
  const pressed = (tabs: HTMLButtonElement[]) => tabs.find((t) => t.getAttribute("aria-pressed") === "true");

  /** Switching parts keeps showing whose solution was picked, if they solved the other part too. */
  const followAuthor = (from: Part, to: Part) => {
    const author = pressed(solutionTabs(from))?.dataset.author;
    const tabs = solutionTabs(to);
    const current = pressed(tabs);
    if (!author || current?.dataset.author === author) return;
    const tab = tabs.find((t) => t.dataset.author === author);
    if (!tab) return;
    variants[to] = tab.dataset.variant ?? "";
    // The main solution needs no name in the address, unless it was named in the part left.
    authors[to] = authors[from] ?? (tab === tabs[0] ? undefined : author);
    for (const t of tabs) t.setAttribute("aria-pressed", String(t === tab));
  };

  for (const button of partButtons) {
    button.addEventListener("click", () => {
      const from = part;
      part = Number(button.dataset.part) as Part;
      if (part !== from) followAuthor(from, part);
      for (const b of partButtons) b.setAttribute("aria-pressed", String(b === button));
      // A choice can name each part's own sample.
      offered = availableOptions(runner.options, random, part);
      renderOptions(optionsEl, offered, options, run);
      showCode();
      showAddress();
      run();
    });
  }

  // A part's solutions: an avatar per author, and the visualization follows the one picked.
  for (const group of root.querySelectorAll<HTMLElement>("[data-code-name]")) {
    const tabs = [...group.querySelectorAll<HTMLButtonElement>("[data-variant]")];
    for (const tab of tabs) {
      tab.addEventListener("click", () => {
        const variant = tab.dataset.variant ?? "";
        const changed = variant !== variants[part];
        variants[part] = variant;
        authors[part] = tab.dataset.author;
        for (const t of tabs) t.setAttribute("aria-pressed", String(t === tab));
        showCode();
        showAddress();
        // Picking the solution already shown only names it in the address.
        if (changed) run();
      });
    }
  }

  // Picking someone in the review's ranking picks their solution, as their avatar does.
  for (const entry of root.querySelectorAll<HTMLElement>("[data-review-author]")) {
    const pick = () => {
      const reviewPart = entry.closest<HTMLElement>("[data-review-part]")?.dataset.reviewPart;
      const tabs = [...root.querySelectorAll<HTMLButtonElement>(`[data-code-name="${reviewPart}"] [data-variant]`)].filter(
        (t) => t.dataset.author === entry.dataset.reviewAuthor,
      );
      // Keep the author's solution already shown, if they have more than one.
      (tabs.find((t) => t.getAttribute("aria-pressed") === "true") ?? tabs[0])?.click();
    };
    entry.addEventListener("click", () => {
      // Selecting text in the review isn't a pick.
      if (!getSelection()?.isCollapsed) return;
      pick();
    });
    entry.addEventListener("keydown", (event) => {
      if (event.target !== entry || (event.key !== "Enter" && event.key !== " ")) return;
      event.preventDefault();
      pick();
    });
  }

  runButton.addEventListener("click", run);

  // The observer's first callback starts the initial run; later ones refit the
  // canvas right away (before the next paint, so it never shows stretched)
  // and let the run adapt without going back to the start.
  let lastSize = "";
  const sizes = new ResizeObserver(() => {
    const { width, height } = canvas.getBoundingClientRect();
    const size = `${Math.round(width)}x${Math.round(height)}`;
    if (size === lastSize) return;
    const first = lastSize === "";
    lastSize = size;
    if (first) run();
    else runner.resize();
  });
  sizes.observe(canvas);
  signal.addEventListener("abort", () => sizes.disconnect(), { once: true });

  // Light/dark switch (see `theme.ts`): recolour the run where it is.
  document.addEventListener("themechange", () => runner.restyle(), { signal });

  window.addEventListener("pagehide", () => runner.stop(), { signal });
}
