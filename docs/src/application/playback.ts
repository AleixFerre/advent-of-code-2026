/**
 * Player for a visualization's `Timeline`: keeps the current time, play/pause
 * and speed, advances the timeline on every frame and notifies listeners
 * (the transport controls) of each change. While playing, it also plays the
 * timeline's sound cues as it crosses them.
 */
import type { SoundCue } from "../domain/sound";
import type { Timeline, Trace } from "../domain/visualization";
import type { FrameScheduler, SoundPlayer } from "./ports";

export const MIN_SPEED = 0.25;
export const MAX_SPEED = 256;
/** Longest step a single frame may advance, so a backgrounded tab doesn't jump ahead. */
const MAX_FRAME_SECONDS = 0.1;

export interface PlaybackState {
  /** Whether a timeline is loaded (controls are hidden otherwise). */
  loaded: boolean;
  /** Timeline time, in seconds at 1×. */
  time: number;
  duration: number;
  /**
   * Where the seek bar is, and its length. Measured in seconds of playback at
   * auto speed, so stretches the timeline plays fast take little room on the bar.
   */
  position: number;
  length: number;
  playing: boolean;
  speed: number;
  /** Speed is following the timeline's `autoSpeed` curve. */
  autoSpeed: boolean;
  /** The timeline defines an `autoSpeed` curve. */
  hasAutoSpeed: boolean;
  /** The timeline's chapters, measured in seek bar positions like `position`. */
  chapters: ChapterSpan[];
  /** Index in `chapters` of the one being shown, or -1 when there are none. */
  chapter: number;
  /** What the solution's code is doing right now, if the timeline says. */
  trace?: Trace;
}

export interface ChapterSpan {
  label: string;
  start: number;
  end: number;
}

/** Seek bar seconds within which "previous chapter" restarts the current one instead. */
const CHAPTER_RESTART_GRACE = 1;

export type PlaybackListener = (state: PlaybackState) => void;

export interface Playback {
  state(): PlaybackState;
  /** Shows `timeline` and starts playing it; unloads it when `signal` aborts. */
  load(timeline: Timeline, signal: AbortSignal): void;
  unload(): void;
  /** Draws the current instant again, e.g. after the surface was resized. */
  redraw(): void;
  play(): void;
  pause(): void;
  toggle(): void;
  /** Jumps to a seek bar position (see `PlaybackState.position`). */
  seek(position: number): void;
  /** Sets a manual speed, which turns auto speed off. */
  setSpeed(speed: number): void;
  setAutoSpeed(on: boolean): void;
  /** Jumps to the start of the current chapter, or of the previous one when already near it. */
  previousChapter(): void;
  /** Jumps to the start of the next chapter, or to the end on the last one. */
  nextChapter(): void;
  subscribe(listener: PlaybackListener): () => void;
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const lerp = (a: number, b: number, p: number) => a + (b - a) * p;
const clampSpeed = (speed: number) => clamp(speed, MIN_SPEED, MAX_SPEED);

/** Maps timeline time to seek bar position and back. */
interface SeekScale {
  length: number;
  toPosition(time: number): number;
  toTime(position: number): number;
}

/** Samples of the speed curve; fine enough that a sharp speed drop lands within a few ms of timeline. */
const SCALE_STEPS = 20_000;

function createSeekScale(timeline: Timeline): SeekScale {
  const { duration, autoSpeed } = timeline;
  if (!autoSpeed || duration <= 0) {
    return { length: duration, toPosition: (t) => t, toTime: (p) => p };
  }

  // positions[i] = seconds of playback (at auto speed) to reach time i * step.
  const step = duration / SCALE_STEPS;
  const positions = new Float64Array(SCALE_STEPS + 1);
  for (let i = 0; i < SCALE_STEPS; i++) {
    positions[i + 1] = positions[i]! + step / clampSpeed(autoSpeed((i + 0.5) * step));
  }

  return {
    length: positions[SCALE_STEPS]!,
    toPosition(time) {
      const x = clamp(time / step, 0, SCALE_STEPS);
      const i = Math.min(SCALE_STEPS - 1, Math.floor(x));
      return lerp(positions[i]!, positions[i + 1]!, x - i);
    },
    toTime(position) {
      let lo = 0;
      let hi = SCALE_STEPS;
      while (hi - lo > 1) {
        const mid = (lo + hi) >> 1;
        if (positions[mid]! <= position) lo = mid;
        else hi = mid;
      }
      const span = positions[hi]! - positions[lo]!;
      const fraction = span > 0 ? clamp((position - positions[lo]!) / span, 0, 1) : 0;
      return (lo + fraction) * step;
    },
  };
}

function chapterSpans(timeline: Timeline, scale: SeekScale): ChapterSpan[] {
  const list = timeline.chapters ?? [];
  return list.map((chapter, i) => ({
    label: chapter.label,
    start: scale.toPosition(chapter.start),
    end: scale.toPosition(list[i + 1]?.start ?? timeline.duration),
  }));
}

export function createPlayback(frames: FrameScheduler, sound?: SoundPlayer): Playback {
  let timeline: Timeline | undefined;
  /** The timeline's cues, sorted by time. */
  let cues: SoundCue[] = [];
  let scale: SeekScale | undefined;
  let time = 0;
  let playing = false;
  let speed = 1;
  let auto = true;
  /** Bumped to invalidate frames already scheduled by a previous loop. */
  let generation = 0;
  let chapters: ChapterSpan[] = [];
  const listeners = new Set<PlaybackListener>();

  function chapterAt(position: number): number {
    let index = -1;
    chapters.forEach((chapter, i) => {
      // The tolerance absorbs rounding when seeking to a chapter's exact start.
      if (chapter.start <= position + 1e-6) index = i;
    });
    return chapters.length > 0 ? Math.max(0, index) : -1;
  }

  function state(): PlaybackState {
    const position = scale?.toPosition(time) ?? 0;
    return {
      loaded: timeline !== undefined,
      time,
      duration: timeline?.duration ?? 0,
      position,
      length: scale?.length ?? 0,
      playing,
      speed,
      autoSpeed: auto && Boolean(timeline?.autoSpeed),
      hasAutoSpeed: Boolean(timeline?.autoSpeed),
      chapters,
      chapter: chapterAt(position),
      trace: timeline?.trace?.(time),
    };
  }

  function emit() {
    const snapshot = state();
    for (const listener of listeners) listener(snapshot);
  }

  function followAutoSpeed() {
    if (auto && timeline?.autoSpeed) speed = clampSpeed(timeline.autoSpeed(time));
  }

  function render() {
    followAutoSpeed();
    timeline?.draw(time);
    emit();
  }

  /** Plays the cues in [from, to): each one exactly once, even across a pause. */
  function playCues(from: number, to: number) {
    if (!sound || to <= from) return;
    let lo = 0;
    let hi = cues.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cues[mid]!.at < from) lo = mid + 1;
      else hi = mid;
    }
    for (let i = lo; i < cues.length && cues[i]!.at < to; i++) {
      const { at: _, sound: name, duration, ...options } = cues[i]!;
      // Durations are in timeline seconds: at 4× a 2 s riser lasts 0.5 s.
      sound.play(name, duration === undefined ? options : { ...options, duration: duration / speed });
    }
  }

  /**
   * Timeline time after `dt` real seconds. With auto speed on, steps along the
   * seek scale (which integrates the speed curve), so a fast stretch can't carry
   * a whole frame's worth of speed into a slow one that follows and skip it.
   */
  function advance(from: number, dt: number): number {
    if (auto && timeline?.autoSpeed && scale) {
      return scale.toTime(scale.toPosition(from) + dt);
    }
    return from + dt * speed;
  }

  function startLoop() {
    const current = ++generation;
    let last: number | undefined;
    const tick = (now: number) => {
      if (current !== generation || !playing || !timeline) return;
      const dt = last === undefined ? 0 : Math.min(MAX_FRAME_SECONDS, (now - last) / 1000);
      last = now;
      const from = time;
      time = Math.min(timeline.duration, advance(time, dt));
      playCues(from, time);
      if (time >= timeline.duration) playing = false;
      render();
      if (playing) frames(tick);
    };
    frames(tick);
  }

  const playback: Playback = {
    state,

    load(next, signal) {
      playback.unload();
      timeline = next;
      scale = createSeekScale(next);
      chapters = chapterSpans(next, scale);
      cues = [...(next.cues ?? [])].sort((a, b) => a.at - b.at);
      time = 0;
      speed = 1;
      auto = true;
      signal.addEventListener("abort", () => {
        if (timeline === next) playback.unload();
      });
      render();
      playback.play();
    },

    unload() {
      generation++;
      timeline = undefined;
      scale = undefined;
      chapters = [];
      cues = [];
      playing = false;
      time = 0;
      sound?.silence();
      emit();
    },

    redraw() {
      timeline?.draw(time);
    },

    play() {
      if (!timeline || playing) return;
      if (time >= timeline.duration) time = 0;
      playing = true;
      emit();
      startLoop();
    },

    pause() {
      if (!playing) return;
      playing = false;
      generation++;
      sound?.silence();
      emit();
    },

    toggle() {
      if (playing) playback.pause();
      else playback.play();
    },

    seek(position) {
      if (!timeline || !scale) return;
      time = clamp(scale.toTime(position), 0, timeline.duration);
      sound?.silence();
      render();
    },

    setSpeed(next) {
      auto = false;
      speed = clampSpeed(next);
      emit();
    },

    setAutoSpeed(on) {
      auto = on;
      followAutoSpeed();
      emit();
    },

    previousChapter() {
      if (!scale) return;
      const position = scale.toPosition(time);
      const index = chapterAt(position);
      if (index === -1) return playback.seek(0);
      const current = chapters[index]!;
      const target = position - current.start > CHAPTER_RESTART_GRACE ? current : chapters[index - 1];
      playback.seek(target?.start ?? 0);
    },

    nextChapter() {
      if (!scale) return;
      const next = chapters[chapterAt(scale.toPosition(time)) + 1];
      playback.seek(next?.start ?? scale.length);
    },

    subscribe(listener) {
      listeners.add(listener);
      listener(state());
      return () => listeners.delete(listener);
    },
  };

  return playback;
}
