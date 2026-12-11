/**
 * Day 2 as a colour wheel: every move of the input is a chip that flies from
 * the tape into the sector of its colour while a needle turns clockwise to it.
 * The sectors it turns are the move's distance, and each distance drops a box
 * into a histogram that is added up at the end (1×a + 2×b + ... = sum).
 *
 * Part 2 first counts the colours into the wheel, then replays the greedy
 * ordering: a ghost needle probes 5, 4, ... sectors away and every colour
 * leaves its sector as one block, a row of `indexAmount`. The sum then goes
 * row by row: the needle laps once for the colour's `amount × 6` and jumps to
 * the next colour, which saves `6 − d` (the jump is that colour's first move).
 *
 * Part 2's alternative (`day2-2-arnau.ts`) counts the same way, then looks
 * clockwise from o for the first colour that appears (the empty ones are its
 * `edgecase`) and sums `(n − 1) × 6 + 1 + edgecase`: the needle laps for all
 * moves but one and ends `1 + edgecase` sectors past red.
 *
 * Part 2's reference (`day2-2-reference.ts`) counts nothing: its program flies
 * into the wheel once while a ladder keeps `lowest`, the smallest colour after
 * red, then `program.length * LAP - (LAP - lowest)` is a lap of the needle and
 * a step back to `lowest`.
 *
 * Joel's part 2 (`day2-2-joel.java`) plays the robot: the instructions are a
 * grid of chips, every move tries rankings 1 to 6 (the current colour, then 5,
 * 4... sectors on) with `indexOf` scanning the grid, and the first hit flies to
 * the wheel and is deleted, closing the gap.
 *
 * Everything is drawn from the timeline position alone, so it can be scrubbed.
 * Drawn like a blueprint, as day 1, with the colours of the wheel on top.
 *
 * Sounds like a music box: every chip pops off the tape, the needle ticks once
 * per sector it passes and the landing rings the colour's own note (a bell
 * when it turned a full lap); the sum is a riser, a bass drop and a jackpot.
 */
import { scaleStep, type SoundCue } from "../../domain/sound";
import { defineVisualization, type Chapter, type Timeline, type Trace } from "../../domain/visualization";
import {
  AMOUNT,
  COLORS,
  parseMoves,
  solve,
  type Alt,
  type Day2Model,
  type Group,
  type LowestPass,
  type OrderStep,
  type Simulation,
  type Walk,
} from "./model";
import sample from "./sample.txt?raw";
// No o or y, so the alternative's `edgecase` is 2 (with every colour there it is always 0).
import sampleEdge from "./sample-edge.txt?raw";

type Version = "small" | "edge" | "full";

interface Pace {
  /** Seconds (at 1×) between two chips leaving the tape. */
  spawn: number;
  /** Seconds (at 1×) a chip takes to reach the wheel. */
  fly: number;
  /** Auto speed after `k` chips have left the tape. */
  autoSpeed(k: number): number;
}

const PACES: Record<Version, Pace> = {
  small: { spawn: 0.9, fly: 1.2, autoSpeed: (k) => 1 + k / 12 },
  edge: { spawn: 0.9, fly: 1.2, autoSpeed: (k) => 1 + k / 12 },
  // Slow for the first ~20 chips, then keeps accelerating (capped by the player).
  full: { spawn: 0.4, fly: 0.9, autoSpeed: (k) => 1 + (k / 20) ** 2 },
};

/** Real seconds a stream takes to slow down by a factor of e before it ends (256× to 1× in 1 s). */
const BRAKE = 1 / Math.log(256);
const brake = (left: number) => 1 + Math.max(0, left) / BRAKE;

const PAD = 16;
const TAPE_Y = 24;
/** Where the wheel and the histogram (or part 2's table) start. */
const MAIN_TOP = 76;
/** Room kept free at the bottom for the sum. */
const FORMULA_SPACE = 72;
/** Timeline seconds a sector and a box stay lit after a chip lands. */
const LAND_GLOW = 0.5;
const ARC = 40;
/** Share of the spawn interval the needle takes to turn; it lands with the chip. */
const SWEEP = 0.8;

// Part 2's ordering, in timeline seconds.
const PUSH = 0.9;
const PROBE = 0.32;
const DELETE = 0.35;
const MOVE = 0.75;
const STEP_GAP = 0.25;
const RETURN = 1;

// Part 2's sum, per row of `indexAmount`, in timeline seconds.
/** The needle's lap for `amount × 6`, then a short glow. */
const LAP_SPIN = 1;
const LAPS = 1.4;
/** The jump to the next colour, then a short glow. */
const JUMP_SPIN = 0.6;
const JUMP = 1;
/** The last row has no next colour: only `if (next)` runs. */
const CHECK = 0.6;
const ROW_GAP = 0.3;

// Part 2's alternative: the `edgecase` loop, in timeline seconds.
/** `arrCount` and `edgecase = 0` before the loop. */
const SCAN_LEAD = 0.8;
const SCAN = 0.6;
/** Pause after the loop, while the conclusion shows under the table. */
const SCAN_READ = 2.2;

// Joel's part 2, per move. Shares of the pace, so the full input goes faster.
/** `indexOf` scanning the string for one ranking, as a share of `spawn`. */
const SIM_SCAN = 0.45;
/** The found character flying to the wheel, as a share of `fly`. */
const SIM_FLY = 0.7;
/** `deleteCharAt`: the gap closing, as a share of `spawn`. */
const SIM_CLOSE = 0.3;
/**
 * Seconds per probe of a move that jumps (ranking 1 missed). Not paced: auto
 * speed is back to 1× there, so every miss can be followed.
 */
const SIM_PROBE = 0.6;
/** Share of a probe spent scanning; the rest shows what `indexOf` returned. */
const SCAN_SHARE = 0.7;

const TAG_STAGGER = 0.25;
/** Seconds a term takes to grow its card before flying. */
const TAG_FADE = 0.4;
const TAG_FLY = 0.9;

/** Colour of each sector, r o y g b v. */
const HUES = ["#e5484d", "#ee8a2b", "#c99a00", "#2e9e63", "#2f80e0", "#8e4ec6"];

// --- math helpers ------------------------------------------------------------

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

const TAU = Math.PI * 2;
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const lerp = (a: number, b: number, p: number) => a + (b - a) * p;
const ease = (p: number) => (p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2);
/** Inverse of `ease`: the progress at which it reaches `y`. */
const unease = (y: number) => (y < 0.5 ? Math.cbrt(y / 4) : 1 - Math.cbrt(2 * (1 - y)) / 2);
const progress = (t: number, start: number, end: number) => clamp((t - start) / (end - start), 0, 1);
const lerpRect = (a: Rect, b: Rect, p: number): Rect => ({
  x: lerp(a.x, b.x, p),
  y: lerp(a.y, b.y, p),
  w: lerp(a.w, b.w, p),
  h: lerp(a.h, b.h, p),
});
/** Angle of the needle `steps` sectors clockwise from red, which is on top. */
const angleOf = (steps: number) => -Math.PI / 2 + (steps * TAU) / AMOUNT;
const fmt = (n: number) => n.toLocaleString("en-US");
const colorVar = (color: number) => `${color} (${COLORS[color]})`;

/** Any CSS colour as [r, g, b], using the canvas to normalise it. */
function rgb(ctx: CanvasRenderingContext2D, color: string): [number, number, number] {
  ctx.fillStyle = "#000";
  ctx.fillStyle = color;
  const c = String(ctx.fillStyle);
  if (c.startsWith("#")) return [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)) as [number, number, number];
  const [r = 0, g = 0, b = 0] = c.match(/[\d.]+/g)?.map(Number) ?? [];
  return [r, g, b];
}

function mixColor(ctx: CanvasRenderingContext2D, a: string, b: string, p: number) {
  const ca = rgb(ctx, a);
  const cb = rgb(ctx, b);
  return `rgb(${ca.map((v, i) => Math.round(lerp(v, cb[i]!, p))).join(" ")})`;
}

// --- schedule ------------------------------------------------------------------

/** Chips leaving the tape one after another and landing on the wheel. */
interface Stream {
  start: number;
  spawn: number;
  fly: number;
  /** Seconds the needle turns, ending when the chip lands. */
  sweep: number;
  n: number;
  /** When the last chip lands. */
  end: number;
}

function stream(start: number, n: number, pace: Pace): Stream {
  return {
    start,
    spawn: pace.spawn,
    fly: pace.fly,
    sweep: SWEEP * Math.min(pace.spawn, pace.fly),
    n,
    end: n > 0 ? start + (n - 1) * pace.spawn + pace.fly : start,
  };
}

const spawnAt = (s: Stream, i: number) => s.start + i * s.spawn;
const landAt = (s: Stream, i: number) => spawnAt(s, i) + s.fly;
const spawnedBy = (s: Stream, t: number) => clamp(Math.floor((t - s.start) / s.spawn) + 1, 0, s.n);
const landedBy = (s: Stream, t: number) => clamp(Math.floor((t - s.start - s.fly) / s.spawn) + 1, 0, s.n);

/** When each part of one turn of part 2's `while` loop happens. */
interface StepTimes {
  pushAt: number;
  probeAt: number[];
  deleteAt: number;
  moveAt: number;
  endAt: number;
}

/** When each part of one turn of part 2's summing loop happens. */
interface RowTimes {
  lapAt: number;
  /** The jump to the next colour starts (or `if (next)` fails, on the last row). */
  jumpAt: number;
  endAt: number;
}

/**
 * Joel's moves, one after another (they never overlap: each one's `indexOf`
 * runs on the string the previous one left). Times by move index.
 */
interface SimTimes {
  /** The move starts: its first probe. */
  start: number[];
  /** Seconds each probe of the move takes. */
  probe: number[];
  /** `charAt(posBestInRanking)`: the hit lifts out of the string and flies. */
  liftAt: number[];
  /** It lands: `totalDistanceRobot += distanceMoved`, `currentPosIdx = nextPos`. */
  landAt: number[];
  /** `deleteCharAt`: the gap closes until the next move starts. */
  closeAt: number[];
  fly: number;
  close: number;
  /** Seconds the needle turns, ending when the chip lands. */
  sweep: number;
  /** Moves that start a run of one colour (the first, and each jump): auto speed starts over there. */
  blocks: number[];
  /** For each colour: the move that deletes its last character, or -1. */
  lastOf: number[];
  /** `totalDistanceRobot` as it grows, for the number under the grid. */
  changes: SumChange[];
  /** The last gap has closed: the string is empty. */
  end: number;
}

/** The reference's `program.length * LAP - (LAP - lowest)`: a lap, then back to `lowest`. */
interface LowestTimes {
  lapAt: number;
  lapEnd: number;
  backAt: number;
  backEnd: number;
  answerAt: number;
}

interface Schedule {
  /** Part 2: counting the input into the wheel. */
  count?: Stream;
  /** Part 2's reference: the program read once, for `lowest`. */
  read?: Stream;
  /** Part 2's reference: its formula. */
  lowest?: LowestTimes;
  /** Joel's part 2: the moves. */
  sim?: SimTimes;
  /** Part 2: one entry per ordering step. */
  order: StepTimes[];
  orderStart: number;
  /** Part 2: the needle goes back to red before summing. */
  returnStart: number;
  /** Part 1: the needle walks the input. */
  walk?: Stream;
  /** Part 2: one entry per row of `indexAmount`. */
  rows: RowTimes[];
  /** Part 2's alternative: when the `edgecase` loop starts, and when it looks at each colour. */
  scanStart: number;
  scan: number[];
  sumStart: number;
  mulEnd: number;
  resultEnd: number;
  duration: number;
}

/** Distances that appear in part 1's walk, ascending: the terms of its sum. */
const termsOf = (walk: Walk) => walk.perDistance.flatMap((c, i) => (c > 0 ? [i + 1] : []));

/**
 * The cards that fly into part 1's final sum, `d×count`. None in part 2 or
 * its alternatives: there one number under the table adds up as the needle
 * goes (see `drawSum`).
 */
function termTexts(model: Day2Model): string[] {
  if (!model.walk) return [];
  const w = model.walk!;
  return termsOf(w).map((d) => `${d}×${fmt(w.perDistance[d - 1]!)}`);
}

function createSchedule(model: Day2Model, pace: Pace): Schedule {
  let t = 1;
  let count: Stream | undefined;
  const order: StepTimes[] = [];
  const rows: RowTimes[] = [];
  const scan: number[] = [];
  let scanStart = 0;
  let orderStart = 0;
  let returnStart = 0;
  let walk: Stream | undefined;
  let read: Stream | undefined;
  let lowest: LowestTimes | undefined;
  let sim: SimTimes | undefined;

  if (model.sim) {
    sim = simSchedule(model.sim, t, pace);
    orderStart = returnStart = scanStart = Infinity;
    t = sim.end + 0.5;
  } else if (model.lowest) {
    read = stream(t, model.input.length, pace);
    t = read.end + 0.8;
    // No loop after the read: `scanStart` is when its conclusion shows (see `drawLowestCaption`).
    scanStart = t;
    orderStart = returnStart = Infinity;
    t += SCAN_READ;
  } else if (model.alt) {
    count = stream(t, model.input.length, pace);
    t = count.end + 0.8;
    // Nothing is ordered: the needle stays hidden (see `countWheel`) until the sum.
    scanStart = t;
    orderStart = returnStart = Infinity;
    t += SCAN_LEAD;
    for (let j = 0; j < model.alt.probes.length; j++) {
      scan.push(t);
      t += SCAN;
    }
    // Time to read where the needle ends (see `drawEdgeCaption`).
    t += SCAN_READ;
  } else if (model.order && model.groups) {
    count = stream(t, model.input.length, pace);
    t = count.end + 0.8;
    orderStart = t;
    for (const step of model.order) {
      const pushAt = t;
      t += PUSH;
      const probeAt = step.probes.map((_, j) => t + j * PROBE);
      t += step.probes.length * PROBE;
      const deleteAt = t;
      t += DELETE;
      const moveAt = t;
      if (step.next !== -1) t += MOVE;
      t += STEP_GAP;
      order.push({ pushAt, probeAt, deleteAt, moveAt, endAt: t });
    }
    returnStart = t;
    t += RETURN + 0.3;
    for (const group of model.groups) {
      const lapAt = t;
      t += LAPS;
      const jumpAt = t;
      t += (group.next === -1 ? CHECK : JUMP) + ROW_GAP;
      rows.push({ lapAt, jumpAt, endAt: t });
    }
    t += 0.5;
  } else {
    walk = stream(t, model.walk!.moves.length, pace);
    t = walk.end + 0.8;
  }

  const sumStart = t;
  const terms = termTexts(model).length;
  if (model.lowest) lowest = lowestTimes(sumStart, model.lowest);
  // Part 2 (and Joel's) only lights up its sum, already added up; the formulas add their terms first.
  const mulEnd = model.alt
    ? altSumTimes(sumStart, model.alt.edgecase).answerAt + ANSWER_POP
    : lowest
      ? lowest.answerAt + ANSWER_POP
      : model.groups || model.sim
        ? sumStart + ANSWER_POP
        : sumStart + Math.max(0, terms - 1) * TAG_STAGGER + TAG_FADE + TAG_FLY;
  const resultEnd = mulEnd + 0.8;
  return {
    count,
    read,
    lowest,
    sim,
    order,
    orderStart,
    returnStart,
    walk,
    rows,
    scanStart,
    scan,
    sumStart,
    mulEnd,
    resultEnd,
    duration: resultEnd + 1.5,
  };
}

/** Index of the last of the ascending `times` at or before `t`, -1 if none. */
function lastAtOrBefore(times: number[], t: number): number {
  let lo = 0;
  let hi = times.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (times[mid]! <= t) lo = mid + 1;
    else hi = mid;
  }
  return lo - 1;
}

/**
 * Joel's moves from `t`. A move that only tries ranking 1 (the same colour
 * again, the usual case) scans quickly; one that jumps tries several rankings
 * at `SIM_PROBE` each, and starts a new block for auto speed.
 */
function simSchedule(sim: Simulation, t: number, pace: Pace): SimTimes {
  const times: SimTimes = {
    start: [],
    probe: [],
    liftAt: [],
    landAt: [],
    closeAt: [],
    fly: pace.fly * SIM_FLY,
    close: pace.spawn * SIM_CLOSE,
    sweep: 0,
    blocks: [],
    lastOf: new Array<number>(AMOUNT).fill(-1),
    changes: [],
    end: t,
  };
  times.sweep = SWEEP * times.fly;
  sim.steps.forEach((step, k) => {
    const jump = k === 0 || step.probes.length > 1;
    if (jump) times.blocks.push(k);
    const probe = jump ? SIM_PROBE : pace.spawn * SIM_SCAN;
    times.start.push(t);
    times.probe.push(probe);
    t += step.probes.length * probe;
    times.liftAt.push(t);
    t += times.fly;
    times.landAt.push(t);
    times.closeAt.push(t);
    t += times.close;
    times.lastOf[step.color] = k;
    times.changes.push({ at: times.landAt[k]!, value: step.totalAfter });
  });
  times.end = t;
  return times;
}

/** The reference's formula from `sumStart`: the lap for `program.length * LAP`, then `LAP - lowest` back. */
function lowestTimes(sumStart: number, pass: LowestPass): LowestTimes {
  const lapAt = sumStart + 0.3;
  const lapEnd = lapAt + LAP_SPIN;
  const backAt = lapEnd + 0.25;
  const backEnd = pass.lowest < AMOUNT ? backAt + JUMP_SPIN : lapEnd;
  return { lapAt, lapEnd, backAt, backEnd, answerAt: backEnd + 0.3 };
}

/** Part 2's sum at `t`: each row adds its laps when the lap ends and its correction when the jump lands. */
function sumAt(model: Day2Model, schedule: Schedule, t: number): number {
  let sum = 0;
  model.groups!.forEach((g, k) => {
    const times = schedule.rows[k]!;
    if (t >= times.lapAt + LAP_SPIN) sum = g.sumAfterLaps;
    if (t >= times.jumpAt + JUMP_SPIN) sum = g.sumAfter;
  });
  return sum;
}

// --- layout --------------------------------------------------------------------

interface Wheel {
  cx: number;
  cy: number;
  /** Outer radius of the sectors. */
  R: number;
  /** Inner radius (the hub sits inside it). */
  r0: number;
}

interface Layout {
  width: number;
  height: number;
  wheel: Wheel;
  /** Part 1's histogram, or part 2's `indexAmount` table. */
  hist: Rect;
  tape: Rect & { pitch: number };
}

function layout(chip: number, width: number, height: number): Layout {
  const top = MAIN_TOP;
  const area: Rect = { x: PAD, y: top, w: width - 2 * PAD, h: Math.max(120, height - top - PAD - FORMULA_SPACE) };
  const gap = 32;

  let wheelBox: Rect;
  let hist: Rect;
  if (area.w >= area.h * 1.6) {
    // Side by side, centred as a group.
    const size = Math.min(area.h, area.w * 0.5);
    const histW = Math.min(area.w - size - gap, 6 * 84);
    const x0 = area.x + (area.w - (size + gap + histW)) / 2;
    wheelBox = { x: x0, y: area.y, w: size, h: area.h };
    hist = { x: x0 + size + gap, y: area.y, w: histW, h: area.h };
  } else {
    const wheelH = area.h * 0.58;
    wheelBox = { x: area.x, y: area.y, w: area.w, h: wheelH };
    hist = { x: area.x, y: area.y + wheelH + 12, w: area.w, h: area.h - wheelH - 12 };
  }

  // Leaves room around the wheel for the colour letters.
  const R = Math.max(30, Math.min(wheelBox.w, wheelBox.h) / 2 - 22);
  const labelW = 72;
  return {
    width,
    height,
    wheel: { cx: wheelBox.x + wheelBox.w / 2, cy: wheelBox.y + wheelBox.h / 2, R, r0: R * 0.3 },
    hist,
    tape: { x: PAD + labelW, y: TAPE_Y, w: chip, h: chip, pitch: chip + 6 },
  };
}

/** Where a chip of `color` lands: the middle of its sector. */
function sectorPoint(wheel: Wheel, color: number, size: number): Rect {
  const a = angleOf(color);
  const r = (wheel.r0 + wheel.R) / 2;
  return { x: wheel.cx + Math.cos(a) * r - size / 2, y: wheel.cy + Math.sin(a) * r - size / 2, w: size, h: size };
}

interface HistGeometry {
  x0: number;
  colW: number;
  boxW: number;
  /** y of the bucket floors. */
  base: number;
  /** Height of one box (gap included). */
  slot: number;
  gap: number;
  /** Whether boxes are drawn one by one (otherwise as solid bars). */
  boxes: boolean;
  labelH: number;
  top: number;
}

function histGeometry(hist: Rect, maxCount: number): HistGeometry {
  const colW = Math.min(84, hist.w / AMOUNT);
  const boxW = Math.max(6, Math.min(52, colW - 14));
  const labelH = 20;
  const top = hist.y + 16 + 16;
  const base = hist.y + hist.h - labelH;
  const avail = Math.max(10, base - top - 4);
  const slot = Math.min(22, avail / Math.max(1, maxCount));
  const boxes = slot >= 6;
  return {
    x0: hist.x + (hist.w - AMOUNT * colW) / 2,
    colW,
    boxW,
    base,
    slot,
    gap: boxes ? (slot >= 10 ? 2 : 1) : 0,
    boxes,
    labelH,
    top: base - avail - 3,
  };
}

const columnLeft = (g: HistGeometry, d: number) => g.x0 + (d - 1) * g.colW + (g.colW - g.boxW) / 2;

/** Part 2's `indexAmount` table: one row per colour, at most six. */
interface TableGeometry {
  x: number;
  w: number;
  /** y of the header line. */
  head: number;
  /** y of the first row. */
  top: number;
  rowH: number;
  /** Left edge of each column: the block, `amount × 6`, the jump, and the right edge of the sum. */
  cols: { block: number; blockW: number; laps: number; jump: number; sum: number };
}

function tableGeometry(hist: Rect, rows: number = AMOUNT): TableGeometry {
  const w = Math.min(hist.w, 480);
  const x = hist.x + (hist.w - w) / 2;
  const head = hist.y + 8;
  const top = hist.y + 22;
  const rowH = clamp((hist.y + hist.h - top) / rows, 18, 44);
  return {
    x,
    w,
    head,
    top,
    rowH,
    cols: { block: x, blockW: w * 0.2, laps: x + w * 0.25, jump: x + w * 0.55, sum: x + w },
  };
}

const rowRect = (g: TableGeometry, k: number): Rect => ({ x: g.x, y: g.top + k * g.rowH, w: g.w, h: g.rowH - 6 });
const blockRect = (g: TableGeometry, k: number): Rect => ({ ...rowRect(g, k), w: g.cols.blockW });

// --- theme ---------------------------------------------------------------------

interface Hue {
  solid: string;
  /** Light wash, the fill of a sector or a queued chip. */
  tint: string;
  /** Between wash and colour: counted moves, outlines. */
  soft: string;
  /** Readable text in this colour. */
  text: string;
}

interface Theme {
  surface: string;
  border: string;
  text: string;
  muted: string;
  accent: string;
  onAccent: string;
  inkSoft: string;
  inkTint: string;
  inkMid: string;
  font: string;
  hues: Hue[];
}

function readTheme(canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D): Theme {
  const styles = getComputedStyle(canvas);
  const v = (name: string, fallback: string) => styles.getPropertyValue(name).trim() || fallback;
  const surface = v("--surface", "#ffffff");
  const text = v("--text", "#1e1b2e");
  const accent = v("--accent", "#2b45f5");
  const inkTint = v("--ink-tint", "#edf0ff");
  return {
    surface,
    border: v("--border", "#ebe9f2"),
    text,
    muted: v("--muted", "#625e75"),
    accent,
    onAccent: v("--on-accent", "#ffffff"),
    inkSoft: v("--ink-soft", "#c3ccff"),
    inkTint,
    inkMid: mixColor(ctx, inkTint, accent, 0.45),
    font: styles.fontFamily || "monospace",
    hues: HUES.map((solid) => ({
      solid,
      tint: mixColor(ctx, surface, solid, 0.14),
      soft: mixColor(ctx, surface, solid, 0.45),
      text: mixColor(ctx, solid, text, 0.25),
    })),
  };
}

// --- scene ---------------------------------------------------------------------

interface Scene extends Layout {
  ctx: CanvasRenderingContext2D;
  theme: Theme;
  model: Day2Model;
  schedule: Schedule;
  /** Size of a chip on the tape. */
  chip: number;
  /** Most moves a single colour has (part 2's radial fill). */
  maxColor: number;
  /** Part 1: most moves a single distance has (histogram scale). */
  maxDistance: number;
  /** Part 1: for each distance (index d - 1), indices of the walk moves that turned it, bottom to top. */
  members: number[][];
  status(text: string): void;
}

// --- drawing: chips and tape ---------------------------------------------------

/** One move as a chip with its letter. `heat` (0 to 1) blends it towards the solid colour. */
function drawChip(scene: Scene, rect: Rect, color: number, heat: number, alpha = 1) {
  const { ctx, theme } = scene;
  if (alpha <= 0) return;
  const hue = theme.hues[color]!;
  ctx.globalAlpha = alpha;

  if (rect.h < 8 || rect.w < 8) {
    ctx.fillStyle = heat > 0.5 ? hue.solid : hue.soft;
    ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
    ctx.globalAlpha = 1;
    return;
  }

  ctx.fillStyle = heat <= 0 ? hue.tint : heat >= 1 ? hue.solid : mixColor(ctx, hue.tint, hue.solid, heat);
  ctx.beginPath();
  ctx.roundRect(rect.x, rect.y, rect.w, rect.h, Math.min(4, rect.h / 4));
  ctx.fill();
  ctx.strokeStyle = heat > 0 ? hue.solid : hue.soft;
  ctx.lineWidth = 1;
  ctx.stroke();

  if (rect.h >= 12) {
    ctx.fillStyle = heat <= 0 ? hue.text : heat >= 1 ? theme.onAccent : mixColor(ctx, hue.text, theme.onAccent, heat);
    ctx.font = `700 ${Math.min(14, rect.h * 0.55)}px ${theme.font}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(COLORS[color]!, rect.x + rect.w / 2, rect.y + rect.h / 2 + 1);
  }
  ctx.globalAlpha = 1;
}

/** Upcoming moves of `s` waiting on the tape; the head is where chips take off. */
function drawTape(scene: Scene, t: number, s: Stream | undefined, moves: number[], label: string) {
  const { ctx, theme, tape, width } = scene;

  ctx.fillStyle = theme.muted;
  ctx.font = `11px ${theme.font}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(label, PAD, tape.y + tape.h / 2);

  ctx.strokeStyle = theme.inkSoft;
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 4]);
  ctx.strokeRect(tape.x - 3, tape.y - 3, tape.w + 6, tape.h + 6);
  ctx.setLineDash([]);
  if (!s) return;

  // Leave room on the right for the counter.
  const end = width - PAD - 112;
  const k = (t - s.start) / s.spawn;
  for (let j = Math.max(0, Math.floor(k) + 1); j < moves.length; j++) {
    const x = tape.x + (j - k) * tape.pitch;
    if (x > end) break;
    const fade = clamp((end - x) / (tape.pitch * 3), 0, 1);
    drawChip(scene, { x, y: tape.y, w: tape.w, h: tape.h }, moves[j]!, 0, fade);
  }
}

/** Chips of `s` in the air, from the tape head to the middle of their sector. */
function drawFlying(scene: Scene, t: number, s: Stream, moves: number[]) {
  const { tape, wheel, chip } = scene;
  const spawned = spawnedBy(s, t);
  for (let i = landedBy(s, t); i < spawned; i++) {
    const start = spawnAt(s, i);
    const p = ease(progress(t, start, start + s.fly));
    const target = sectorPoint(wheel, moves[i]!, chip * 0.7);
    const rect = lerpRect({ x: tape.x, y: tape.y, w: tape.w, h: tape.h }, target, p);
    rect.y -= Math.sin(Math.PI * p) * ARC;
    // Sinks into its sector at the very end.
    drawChip(scene, rect, moves[i]!, 1, 1 - progress(p, 0.8, 1));
  }
}

/** A small caption, top right (like day 1's distinct counter). */
function drawCounter(scene: Scene, text: string) {
  const { ctx, theme, width, tape } = scene;
  ctx.fillStyle = theme.muted;
  ctx.font = `11px ${theme.font}`;
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  ctx.fillText(text, width - PAD, tape.y + tape.h / 2);
}

// --- drawing: wheel ------------------------------------------------------------

interface WheelState {
  /** Needle position, in sectors clockwise from red (fractional while turning). */
  steps: number;
  /** For each sector: 0 to 1, lit right after a chip lands. */
  heat: number[];
  /** Part 2: for each sector, the share of the biggest colour it holds (radial bar). */
  fill?: number[];
  /** Part 2: the count written in each sector, if any. */
  counts?: (number | undefined)[];
  /** For each sector: 0 to 1, deleted from the map. */
  gone?: number[];
  /** Arcs the needle just swept, in steps; `back` when it turned anticlockwise (from > to). */
  trails: { from: number; to: number; alpha: number; back?: boolean }[];
  hub: { text: string; color: string; alpha: number };
  /** Opacity of the needle (hidden while it has nothing to do). */
  needle?: number;
  /** Part 2: the colour `findNextOptimum` is looking at; `pending` while the answer is not known yet (no mark). */
  probe?: { color: number; found: boolean; alpha: number; pending?: boolean };
  /** The alternative: colours its loop already looked at, crossed out (missing) or ringed (there). */
  marks?: { color: number; found: boolean; alpha?: number }[];
}

/** Sector `k` between two radii. Edge to edge: the gaps are drawn on top (see `drawWheel`). */
function wedge(ctx: CanvasRenderingContext2D, w: Wheel, k: number, rIn: number, rOut: number) {
  const a0 = angleOf(k - 0.5);
  const a1 = angleOf(k + 0.5);
  ctx.beginPath();
  ctx.arc(w.cx, w.cy, rOut, a0, a1);
  ctx.arc(w.cx, w.cy, rIn, a1, a0, true);
  ctx.closePath();
}

function drawWheel(scene: Scene, state: WheelState, alpha = 1) {
  const { ctx, theme, wheel } = scene;
  const { cx, cy, R, r0 } = wheel;
  const letterFont = clamp(R / 8, 10, 16);
  const countFont = clamp(R / 9, 9, 15);

  for (let k = 0; k < AMOUNT; k++) {
    const hue = theme.hues[k]!;
    const heat = state.heat[k] ?? 0;
    const gone = state.gone?.[k] ?? 0;
    ctx.globalAlpha = alpha * (1 - 0.6 * gone);

    wedge(ctx, wheel, k, r0, R);
    ctx.fillStyle = heat > 0 ? mixColor(ctx, hue.tint, hue.solid, 0.85 * heat) : hue.tint;
    ctx.fill();

    const fill = state.fill?.[k] ?? 0;
    if (fill > 0) {
      wedge(ctx, wheel, k, r0, r0 + (R - r0) * fill);
      ctx.fillStyle = hue.soft;
      ctx.fill();
    }

    // The rim, dashed once the colour is gone.
    ctx.strokeStyle = hue.soft;
    ctx.lineWidth = 1;
    if (gone > 0.5) ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.arc(cx, cy, R - 0.5, angleOf(k - 0.5), angleOf(k + 0.5));
    ctx.stroke();
    ctx.setLineDash([]);

    const count = state.counts?.[k];
    const mid = sectorPoint(wheel, k, 0);
    if (count !== undefined) {
      ctx.fillStyle = hue.text;
      ctx.font = `600 ${countFont}px ${theme.font}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(fmt(count), mid.x, mid.y + 1);
    }

    // The colour's letter, outside the rim.
    const a = angleOf(k);
    ctx.fillStyle = hue.solid;
    ctx.font = `700 ${letterFont}px ${theme.font}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(COLORS[k]!, cx + Math.cos(a) * (R + 13), cy + Math.sin(a) * (R + 13) + 1);
  }
  ctx.globalAlpha = alpha;

  // Gaps between sectors: the same width from the hub to the rim.
  ctx.strokeStyle = theme.surface;
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let k = 0; k < AMOUNT; k++) {
    const a = angleOf(k - 0.5);
    ctx.moveTo(cx + Math.cos(a) * (r0 - 1), cy + Math.sin(a) * (r0 - 1));
    ctx.lineTo(cx + Math.cos(a) * (R + 1), cy + Math.sin(a) * (R + 1));
  }
  ctx.stroke();

  // The needle is a clock hand: a thin line ending in a dot near the rim. The
  // swept arcs run along the dot's circle, as the path it left.
  const dotR = clamp(R / 26, 3.5, 6);
  const trailR = R - dotR - 6;
  const gap = (dotR + 3) / trailR;
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = theme.accent;
  for (const trail of state.trails) {
    // The gap is on the needle's side: its end, or its start going back.
    const start = trail.back ? angleOf(trail.to) + gap : angleOf(trail.from);
    const end = trail.back ? angleOf(trail.from) : angleOf(trail.to) - gap;
    if (trail.alpha <= 0 || end <= start) continue;
    ctx.globalAlpha = alpha * trail.alpha * 0.6;
    ctx.beginPath();
    ctx.arc(cx, cy, trailR, start, end);
    ctx.stroke();
  }
  ctx.globalAlpha = alpha;

  /** A colour looked at: ringed when it is there, crossed out when it is missing. */
  const mark = (color: number, found: boolean) => {
    ctx.strokeStyle = found ? theme.accent : theme.muted;
    if (found) {
      wedge(ctx, wheel, color, r0, R);
      ctx.lineWidth = 2.5;
      ctx.stroke();
      return;
    }
    const m = sectorPoint(wheel, color, 0);
    const s = clamp(R / 14, 5, 10);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(m.x - s, m.y - s);
    ctx.lineTo(m.x + s, m.y + s);
    ctx.moveTo(m.x + s, m.y - s);
    ctx.lineTo(m.x - s, m.y + s);
    ctx.stroke();
  };
  for (const m of state.marks ?? []) {
    ctx.globalAlpha = alpha * (m.alpha ?? 1);
    mark(m.color, m.found);
  }
  ctx.globalAlpha = alpha;

  // `findNextOptimum` (or the alternative's loop) looking at a colour: a dashed ghost needle.
  if (state.probe && state.probe.alpha > 0) {
    const { color, found } = state.probe;
    const a = angleOf(color);
    ctx.globalAlpha = alpha * state.probe.alpha;
    ctx.strokeStyle = found ? theme.accent : theme.muted;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    ctx.lineTo(cx + Math.cos(a) * (R - 4), cy + Math.sin(a) * (R - 4));
    ctx.stroke();
    ctx.setLineDash([]);
    if (!state.probe.pending) mark(color, found);
    ctx.globalAlpha = alpha;
  }

  // Needle: line and dot are one filled shape, so it fades evenly (two
  // overlapping strokes would darken where they meet).
  const a = angleOf(state.steps);
  const ux = Math.cos(a);
  const uy = Math.sin(a);
  /** `r` along the needle, `side` across it. */
  const at = (r: number, side: number) => [cx + ux * r - uy * side, cy + uy * r + ux * side] as const;
  const [dx, dy] = at(trailR, 0);
  const half = 1;
  ctx.globalAlpha = alpha * (state.needle ?? 1);
  // A ring of background around the dot, so it reads on any sector.
  ctx.fillStyle = theme.surface;
  ctx.beginPath();
  ctx.arc(dx, dy, dotR + 2, 0, TAU);
  ctx.fill();
  ctx.fillStyle = theme.accent;
  ctx.beginPath();
  // Wound the same way as the dot (clockwise), so they add up instead of cancelling.
  ctx.moveTo(...at(r0, -half));
  ctx.lineTo(...at(trailR, -half));
  ctx.lineTo(...at(trailR, half));
  ctx.lineTo(...at(r0, half));
  ctx.closePath();
  ctx.moveTo(dx + dotR, dy);
  ctx.arc(dx, dy, dotR, 0, TAU);
  ctx.fill("nonzero");
  ctx.globalAlpha = alpha;

  // Hub: the distance being turned, or the colour the needle is on.
  ctx.fillStyle = theme.surface;
  ctx.strokeStyle = theme.accent;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  // Closes the ring's inner edge, so there is no gap around it. Opaque even on
  // a dimmed wheel: it is the background colour, so it only hides what is under it.
  ctx.arc(cx, cy, r0, 0, TAU);
  ctx.globalAlpha = 1;
  ctx.fill();
  ctx.globalAlpha = alpha;
  ctx.stroke();
  if (state.hub.alpha > 0) {
    ctx.globalAlpha = alpha * state.hub.alpha;
    ctx.fillStyle = state.hub.color;
    // Shrinks long sums (+11,988) to fit inside the hub.
    let size = Math.max(10, r0 * 0.6);
    ctx.font = `700 ${size}px ${theme.font}`;
    const room = r0 * 1.5;
    const textW = ctx.measureText(state.hub.text).width;
    if (textW > room) {
      size = Math.max(8, (size * room) / textW);
      ctx.font = `700 ${size}px ${theme.font}`;
    }
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(state.hub.text, cx, cy + 1);
  }
  ctx.globalAlpha = 1;
}

// --- drawing: histogram ----------------------------------------------------------

/** Boxes per distance after `landed` moves of the walk. */
function drawHistogram(scene: Scene, t: number, landed: number, alpha: number, picked: number) {
  const { ctx, theme, hist, model, schedule, members, maxDistance } = scene;
  const g = histGeometry(hist, maxDistance);
  const s = schedule.walk!;
  const w = model.walk!;
  ctx.globalAlpha = alpha;

  ctx.fillStyle = theme.muted;
  ctx.font = `11px ${theme.font}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText("MOVES BY DISTANCE", g.x0 + (g.colW - g.boxW) / 2 - 3, hist.y + 8);

  for (let d = 1; d <= AMOUNT; d++) {
    const list = members[d - 1]!;
    // Members are in walk order, so the landed ones are a prefix.
    let count = 0;
    while (count < list.length && list[count]! < landed) count++;
    const last = count > 0 ? list[count - 1]! : -1;
    const heat = last >= 0 ? clamp(1 - (t - landAt(s, last)) / LAND_GLOW, 0, 1) : 0;
    const isPicked = picked > 0 && w.perDistance[d - 1]! > 0;
    const left = columnLeft(g, d);
    const right = left + g.boxW;

    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = isPicked ? 1 + picked : 1;
    ctx.beginPath();
    ctx.moveTo(left - 3, g.top);
    ctx.lineTo(left - 3, g.base);
    ctx.lineTo(right + 3, g.base);
    ctx.lineTo(right + 3, g.top);
    ctx.stroke();
    ctx.lineWidth = 1;

    if (g.boxes) {
      for (let slot = 0; slot < count; slot++) {
        const h = clamp(1 - (t - landAt(s, list[slot]!)) / LAND_GLOW, 0, 1);
        const rect: Rect = { x: left, y: g.base - 3 - (slot + 1) * g.slot + g.gap, w: g.boxW, h: g.slot - g.gap };
        ctx.fillStyle = h <= 0 ? theme.inkTint : mixColor(ctx, theme.inkTint, theme.accent, h);
        ctx.beginPath();
        ctx.roundRect(rect.x, rect.y, rect.w, rect.h, Math.min(1.5, rect.h / 4));
        ctx.fill();
        ctx.strokeStyle = theme.accent;
        ctx.stroke();
        if (rect.h >= 13 && rect.w >= 20) {
          ctx.fillStyle = h <= 0 ? theme.text : mixColor(ctx, theme.text, theme.onAccent, h);
          ctx.font = `500 ${Math.min(12, rect.h * 0.5)}px ${theme.font}`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(String(d), rect.x + rect.w / 2, rect.y + rect.h / 2 + 1);
        }
      }
    } else if (count > 0) {
      // Too many to tell apart: one solid bar, its newest box lit.
      const h = Math.max(1.5, count * g.slot);
      ctx.fillStyle = theme.inkMid;
      ctx.fillRect(left, g.base - 3 - h, g.boxW, h);
      if (heat > 0) {
        ctx.globalAlpha = alpha * heat;
        ctx.fillStyle = theme.accent;
        ctx.fillRect(left, g.base - 3 - h, g.boxW, Math.min(h, Math.max(3, g.slot)));
        ctx.globalAlpha = alpha;
      }
    }

    const lit = heat > 0 || isPicked;
    const barTop = g.base - 3 - (g.boxes ? count * g.slot : Math.max(count > 0 ? 1.5 : 0, count * g.slot));
    if (count > 0) {
      ctx.fillStyle = lit ? theme.accent : theme.muted;
      ctx.font = `${lit ? "700 " : ""}11px ${theme.font}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(fmt(count), left + g.boxW / 2, barTop - 9);
    }

    ctx.fillStyle = lit ? theme.accent : theme.muted;
    ctx.font = `${isPicked ? "700 " : ""}13px ${theme.font}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(d), left + g.boxW / 2, g.base + g.labelH / 2 + 1);
  }
  ctx.globalAlpha = 1;
}

// --- drawing: indexAmount table (part 2) -------------------------------------------

function blockText(step: OrderStep) {
  return `${COLORS[step.pos]}×${fmt(step.amount)}`;
}

/** One colour's block: its letter and amount, if they fit. */
function drawBlock(scene: Scene, rect: Rect, step: OrderStep, solid: number) {
  const { ctx, theme } = scene;
  const hue = theme.hues[step.pos]!;
  ctx.fillStyle = solid >= 1 ? hue.solid : solid > 0 ? mixColor(ctx, hue.tint, hue.solid, solid) : hue.tint;
  ctx.beginPath();
  ctx.roundRect(rect.x, rect.y, rect.w, rect.h, Math.min(3, rect.w / 3));
  ctx.fill();
  ctx.strokeStyle = hue.solid;
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.font = `600 11px ${theme.font}`;
  const full = blockText(step);
  const text = ctx.measureText(full).width + 8 <= rect.w ? full : rect.w >= 12 ? COLORS[step.pos]! : "";
  if (!text) return;
  ctx.fillStyle = solid >= 0.5 ? theme.onAccent : hue.text;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, rect.x + rect.w / 2, rect.y + rect.h / 2 + 1);
}

const lapsText = (g: Group) => `${fmt(g.amount)} × ${AMOUNT} = ${fmt(g.laps)}`;
const jumpText = (g: Group) =>
  g.next === -1 ? "no next" : `${COLORS[g.pos]}→${COLORS[g.next]}  ${g.distance} − ${AMOUNT} = −${-g.correction}`;

/** The largest font size, up to `max`, at which every text fits in `room`. */
function fitFont(scene: Scene, texts: string[], room: number, max: number) {
  const { ctx, theme } = scene;
  ctx.font = `500 ${max}px ${theme.font}`;
  const widest = Math.max(1, ...texts.map((text) => ctx.measureText(text).width));
  return Math.max(8, Math.min(max, (max * room) / widest));
}

/**
 * `indexAmount`: a row per colour, filled by the ordering (the block flies in
 * from its sector), then the summing loop adds its laps and its jump.
 */
/** Seconds the table's highlight takes to slide down to the next row. */
const ROW_SLIDE = 0.3;
/** Part 2: seconds the last sum takes to light up as the answer. */
const ANSWER_POP = 0.5;

function drawTable(scene: Scene, t: number, alpha: number) {
  const { ctx, theme, hist, model, schedule, wheel, chip } = scene;
  const groups = model.groups!;
  const g = tableGeometry(hist);
  const { cols } = g;
  const font = Math.min(
    fitFont(scene, groups.map(lapsText), cols.jump - cols.laps - 12, clamp(g.rowH * 0.42, 9, 14)),
    fitFont(scene, groups.map(jumpText), cols.sum - cols.jump, clamp(g.rowH * 0.42, 9, 14)),
  );
  ctx.globalAlpha = alpha;

  ctx.fillStyle = theme.muted;
  ctx.font = `11px ${theme.font}`;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillText("indexAmount", cols.block, g.head);
  ctx.fillText(`amount × ${AMOUNT}`, cols.laps, g.head);
  ctx.fillText(`jump − ${AMOUNT}`, cols.jump, g.head);

  // One highlight for the row being added up: it slides down row by row and
  // fades once the last one is done, instead of outlines popping on and off.
  const rows = schedule.rows;
  const last = rows.at(-1);
  if (last && t >= rows[0]!.lapAt) {
    let k = 0;
    while (k + 1 < rows.length && t >= rows[k + 1]!.lapAt) k++;
    const slide = k > 0 ? ease(progress(t, rows[k]!.lapAt, rows[k]!.lapAt + ROW_SLIDE)) : 1;
    const from = rowRect(g, Math.max(0, k - 1));
    const to = rowRect(g, k);
    const y = lerp(from.y, to.y, slide);
    const shown = progress(t, rows[0]!.lapAt, rows[0]!.lapAt + ROW_SLIDE) * (1 - progress(t, last.endAt, last.endAt + 0.5));
    if (shown > 0) {
      ctx.globalAlpha = alpha * shown;
      ctx.fillStyle = theme.inkTint;
      ctx.beginPath();
      ctx.roundRect(to.x - 4, y - 2, to.w + 8, to.h + 4, 6);
      ctx.fill();
      ctx.globalAlpha = alpha;
    }
  }

  model.order!.forEach((step, k) => {
    const pushed = schedule.order[k]!;
    const p = ease(progress(t, pushed.pushAt, pushed.pushAt + PUSH));
    if (p <= 0) return;
    const target = blockRect(g, k);
    if (p < 1) {
      // The block flies out of its sector into its row.
      ctx.font = `600 11px ${theme.font}`;
      const startW = ctx.measureText(blockText(step)).width + 12;
      const mid = sectorPoint(wheel, step.pos, 0);
      const start: Rect = { x: mid.x - startW / 2, y: mid.y - chip / 2, w: startW, h: chip };
      const rect = lerpRect(start, target, p);
      rect.y -= Math.sin(Math.PI * p) * ARC;
      drawBlock(scene, rect, step, 1);
      return;
    }

    const group = groups[k]!;
    const times = schedule.rows[k]!;
    const row = rowRect(g, k);
    const active = t >= times.lapAt && t < times.endAt;

    const settle = 1 - progress(t, pushed.pushAt + PUSH, pushed.pushAt + PUSH + 0.4);
    drawBlock(scene, target, step, Math.max(settle, active ? 1 : 0));

    const y = row.y + row.h / 2 + 1;
    const lapLanded = times.lapAt + LAP_SPIN;
    const jumpLanded = times.jumpAt + (group.next === -1 ? 0 : JUMP_SPIN);
    ctx.font = `500 ${font}px ${theme.font}`;
    ctx.textAlign = "left";

    const lapsIn = progress(t, lapLanded - 0.1, lapLanded + 0.2);
    if (lapsIn > 0) {
      ctx.globalAlpha = alpha * lapsIn;
      ctx.fillStyle = t < lapLanded + LAND_GLOW ? theme.accent : theme.text;
      ctx.fillText(lapsText(group), cols.laps, y);
    }
    const jumpIn = progress(t, jumpLanded - 0.1, jumpLanded + 0.2);
    if (jumpIn > 0) {
      ctx.globalAlpha = alpha * jumpIn;
      ctx.fillStyle = group.next === -1 ? theme.muted : t < jumpLanded + LAND_GLOW ? theme.accent : theme.text;
      ctx.fillText(jumpText(group), cols.jump, y);
    }
    ctx.globalAlpha = alpha;
  });
  ctx.globalAlpha = 1;
}

/** Seconds part 2's `sum` takes to count to its new value. */
const SUM_TICK = 0.3;

/** One change to the number under the table: when it lands, the value after it, and what it adds. */
interface SumChange {
  at: number;
  value: number;
  label?: string;
}

/** Part 2: each row adds its laps, then takes off what its jump saves. */
function rowChanges(scene: Scene): SumChange[] {
  const { model, schedule } = scene;
  const changes: SumChange[] = [];
  model.groups!.forEach((group, k) => {
    const times = schedule.rows[k]!;
    changes.push({ at: times.lapAt + LAP_SPIN, value: group.sumAfterLaps });
    if (group.next !== -1) changes.push({ at: times.jumpAt + JUMP_SPIN, value: group.sumAfter });
  });
  return changes;
}

/** The alternative: its three terms, each added as the needle walks it. */
function altChanges(scene: Scene): SumChange[] {
  const { model, schedule } = scene;
  const alt = model.alt!;
  const times = altSumTimes(schedule.sumStart, alt.edgecase);
  const laps = (alt.n - 1) * AMOUNT;
  const changes: SumChange[] = [
    { at: times.lapEnd, value: laps, label: ALT_TERM_LABELS[0] },
    { at: times.stepEnd, value: laps + 1, label: ALT_TERM_LABELS[1] },
  ];
  if (alt.edgecase > 0) changes.push({ at: times.skipEnd, value: model.total, label: ALT_TERM_LABELS[2] });
  return changes;
}

/** The reference: the lap for `program.length * LAP`, then what it falls short, `LAP - lowest`. */
function lowestChanges(scene: Scene): SumChange[] {
  const { model, schedule } = scene;
  const pass = model.lowest!;
  const times = schedule.lowest!;
  const changes: SumChange[] = [{ at: times.lapEnd, value: pass.n * AMOUNT }];
  if (pass.lowest < AMOUNT) changes.push({ at: times.backEnd, value: model.total });
  return changes;
}

/** Where the number under the table goes, what it is called and how it changes. */
interface SumView {
  from: number;
  changes: SumChange[];
  label: string;
  cx: number;
  cy: number;
  size: number;
}

function sumView(scene: Scene): SumView {
  const { hist, model, schedule } = scene;
  if (model.sim) {
    // Joel's `totalDistanceRobot`, under the grid, growing move by move.
    const g = gridGeometry(hist, model.input.length);
    return {
      from: schedule.sim!.start[0] ?? 0,
      changes: schedule.sim!.changes,
      label: "totalDistanceRobot =",
      cx: g.x + g.w / 2,
      cy: g.foot + 34,
      size: 24,
    };
  }
  // Under the table's last row, centred on the table.
  const rows = model.lowest ? AMOUNT + 2 : model.alt ? AMOUNT + 1 : schedule.rows.length;
  const g = tableGeometry(hist, model.lowest ? AMOUNT + 2 : model.alt ? AMOUNT + 1 : AMOUNT);
  const size = clamp(g.rowH * 0.7, 18, 28);
  return {
    from: model.groups ? schedule.returnStart : schedule.sumStart,
    changes: model.lowest ? lowestChanges(scene) : model.alt ? altChanges(scene) : rowChanges(scene),
    // The formulas log their result straight away: there is no variable to name.
    label: model.groups ? "sum =" : "answer =",
    cx: g.x + g.w / 2,
    cy: g.top + rows * g.rowH + size,
    size,
  };
}

/**
 * The answer as one number under the table, counting up as it is added to:
 * part 2's `sum`, row by row, the formulas, term by term, or Joel's total,
 * move by move. What was just added floats off beside it; at the end it
 * lights up as the answer (`console.log`).
 */
function drawSum(scene: Scene, t: number) {
  const { ctx, theme, model, schedule } = scene;
  const { from: shownFrom, changes, label, cx, cy, size } = sumView(scene);
  const shown = progress(t, shownFrom, shownFrom + 0.4);
  if (changes.length === 0 || shown <= 0) return;

  const j = changes.findLastIndex((change) => t >= change.at);
  const now = changes[j];
  const next = changes[j + 1];
  const before = j > 0 ? changes[j - 1]!.value : 0;
  const value = now ? Math.round(lerp(before, now.value, ease(progress(t, now.at, now.at + SUM_TICK)))) : 0;
  const answer = ease(progress(t, schedule.mulEnd - ANSWER_POP, schedule.mulEnd));

  ctx.globalAlpha = shown;
  ctx.textBaseline = "middle";

  // "sum = answer" is centred as a whole; the label stays put while the
  // number counts up to its right.
  const labelFont = `500 ${size * 0.55}px ${theme.font}`;
  const numberFont = `700 ${size}px ${theme.font}`;
  ctx.font = labelFont;
  const labelW = ctx.measureText(label).width;
  ctx.font = numberFont;
  const answerW = ctx.measureText(fmt(model.total)).width;
  const left = cx - (labelW + 16 + answerW) / 2;
  ctx.fillStyle = theme.muted;
  ctx.font = labelFont;
  ctx.textAlign = "left";
  ctx.fillText(label, left, cy + 1);

  const text = fmt(value);
  ctx.font = numberFont;
  const textW = ctx.measureText(text).width;
  const x = left + labelW + 16;
  if (answer > 0) {
    const padX = 8 * answer;
    const h = size * (1.2 + 0.3 * answer);
    ctx.globalAlpha = shown * answer;
    ctx.fillStyle = theme.accent;
    ctx.beginPath();
    ctx.roundRect(x - padX, cy - h / 2, textW + 2 * padX, h, h / 2);
    ctx.fill();
    ctx.globalAlpha = shown;
  }
  const fresh = now !== undefined && t < now.at + LAND_GLOW;
  ctx.fillStyle = answer > 0.5 ? theme.onAccent : fresh ? theme.accent : theme.text;
  ctx.textAlign = "left";
  ctx.fillText(text, x, cy + 2);

  // What was just added (or taken off), drifting up as it fades.
  if (now && answer <= 0) {
    const delta = now.value - before;
    // Gone before the next one lands, so they never pile up.
    const fade = progress(t, now.at, Math.min(now.at + 0.9, next?.at ?? Infinity));
    if (fade < 1 && delta !== 0) {
      ctx.globalAlpha = shown * (1 - fade);
      ctx.fillStyle = theme.accent;
      ctx.font = `600 ${size * 0.55}px ${theme.font}`;
      const sign = delta > 0 ? "+" : "−";
      const what = now.label ? ` ${now.label}` : "";
      ctx.fillText(`${sign}${fmt(Math.abs(delta))}${what}`, x + textW + 12, cy - 8 * fade);
    }
  }
  ctx.globalAlpha = 1;
}

/**
 * What the alternative's loop says about colour `i`, once it has looked. Its
 * `edgecase` is how many empty colours come right after red.
 */
const probeText = (alt: Alt, j: number) => {
  const probe = alt.probes[j]!;
  const color = COLORS[probe.i]!;
  return probe.empty ? `${color} empty → edgecase = ${probe.i}` : `${color} is there → break`;
};

/** The footer of the alternative's table. */
const edgecaseText = (edgecase: number) => `edgecase = ${edgecase}`;

/** What each term of the alternative's sum stands for, written beside it as it is added. */
const ALT_TERM_LABELS = ["full laps", "first step", "edgecase"];

/** Where the alternative's needle ends: the first colour after red that is there (red itself if none is). */
function altEnd(alt: Alt) {
  const sectors = 1 + alt.edgecase;
  const missing = alt.probes.filter((probe) => probe.empty).map((probe) => COLORS[probe.i]!);
  return { sectors, color: sectors % AMOUNT, missing };
}

/**
 * Why `edgecase` matters, under the table while the loop runs: part 2's best
 * order goes backwards round the wheel, so it ends on the first colour after
 * red that is there, `1 + edgecase` sectors from red.
 */
function drawEdgeCaption(scene: Scene, t: number) {
  const { ctx, theme, model, schedule, width, height } = scene;
  const alt = model.alt!;
  const fadeIn = progress(t, schedule.scanStart, schedule.scanStart + 0.4);
  const alpha = fadeIn * (1 - progress(t, schedule.sumStart - 0.3, schedule.sumStart));
  if (alpha <= 0) return;

  const done = t >= (schedule.scan.at(-1) ?? schedule.scanStart) + SCAN;
  const end = altEnd(alt);
  const plural = end.sectors === 1 ? "" : "s";
  const skipped = end.missing.length > 0 ? `${end.missing.join(" and ")} empty, skipped` : "Nothing skipped";
  const lines = [
    "The best order ends on the first color after r that is in the input (o, else y, else g…).",
    "The empty colors before it are skipped: the code calls how many it skips edgecase.",
    done ? `${skipped}: it ends on ${COLORS[end.color]}, 1 + ${alt.edgecase} = ${end.sectors} sector${plural} after r.` : "",
  ];
  const font = fitFont(scene, lines, width - 2 * PAD, 12);
  ctx.globalAlpha = alpha;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  lines.forEach((line, k) => {
    ctx.font = `${k === 2 ? "600" : "400"} ${font}px ${theme.font}`;
    ctx.fillStyle = k === 2 ? theme.accent : theme.muted;
    ctx.fillText(line, width / 2, height - PAD - FORMULA_SPACE + 18 + k * (font + 7));
  });
  ctx.globalAlpha = 1;
}

/**
 * The alternative's `leterCount`: every colour, missing ones included, filled
 * by the count; then the `edgecase` loop marks the colours after red it
 * looks at. The last line holds what the formula takes.
 */
/** Font size of the alternative's table: its loop notes have to fit their column. */
function countTableFont(scene: Scene, g: TableGeometry) {
  const alt = scene.model.alt!;
  const texts = alt.probes.map((_, j) => probeText(alt, j));
  return fitFont(scene, texts, g.cols.sum - g.cols.jump, clamp(g.rowH * 0.42, 9, 14));
}

function drawCountTable(scene: Scene, t: number, picked: number) {
  const { ctx, theme, hist, model, schedule, maxColor } = scene;
  const alt = model.alt!;
  const c = schedule.count!;
  const g = tableGeometry(hist, AMOUNT + 1);
  const { cols } = g;
  const landed = landedBy(c, t);
  const counts = new Array<number>(AMOUNT).fill(0);
  for (let i = 0; i < landed; i++) counts[model.input[i]!]!++;
  const heat = landingHeat(c, model.input, t, landed);
  const texts = alt.probes.map((_, j) => probeText(alt, j));
  const font = countTableFont(scene, g);

  ctx.fillStyle = theme.muted;
  ctx.font = `11px ${theme.font}`;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillText("leterCount", cols.block, g.head);
  ctx.fillText("colors after r (edgecase)", cols.jump, g.head);

  const barX = cols.block + g.rowH + 8;
  const barW = Math.max(20, cols.jump - barX - 56);
  for (let k = 0; k < AMOUNT; k++) {
    const row = rowRect(g, k);
    const y = row.y + row.h / 2 + 1;
    const j = alt.probes.findIndex((probe) => probe.i === k);
    const at = j >= 0 ? schedule.scan[j]! : Infinity;
    if (t >= at && t < at + SCAN) {
      ctx.fillStyle = theme.inkTint;
      ctx.strokeStyle = theme.accent;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(row.x - 4, row.y - 2, row.w + 8, row.h + 4, 6);
      ctx.fill();
      ctx.stroke();
      ctx.lineWidth = 1;
    }

    drawChip(scene, { x: cols.block, y: row.y, w: row.h, h: row.h }, k, heat[k]!);
    const share = counts[k]! / maxColor;
    const hue = theme.hues[k]!;
    if (share > 0) {
      ctx.fillStyle = hue.soft;
      ctx.fillRect(barX, row.y + row.h * 0.25, Math.max(2, share * barW), row.h * 0.5);
    }
    ctx.fillStyle = counts[k]! > 0 ? hue.text : theme.muted;
    ctx.font = `600 ${font}px ${theme.font}`;
    ctx.textAlign = "left";
    ctx.fillText(fmt(counts[k]!), barX + share * barW + 6, y);

    if (t >= at) {
      const probe = alt.probes[j]!;
      ctx.globalAlpha = progress(t, at, at + 0.2);
      ctx.fillStyle = probe.empty ? theme.muted : theme.accent;
      ctx.font = `${probe.empty ? "500" : "700"} ${font}px ${theme.font}`;
      ctx.fillText(texts[j]!, cols.jump, y);
      ctx.globalAlpha = 1;
    }
  }

  // What the formula takes, once the count is done.
  const foot = rowRect(g, AMOUNT);
  const y = foot.y + foot.h / 2 + 1;
  ctx.strokeStyle = theme.border;
  ctx.beginPath();
  ctx.moveTo(g.x, foot.y - 3);
  ctx.lineTo(g.x + g.w, foot.y - 3);
  ctx.stroke();
  const lit = picked > 0 ? theme.accent : theme.text;
  ctx.font = `600 ${font}px ${theme.font}`;
  ctx.textAlign = "left";
  ctx.fillStyle = t >= c.end ? lit : theme.muted;
  ctx.fillText(`input.length = ${fmt(landed)}`, cols.block, y);
  const edgecase = alt.probes.reduce((e, probe, j) => (t >= schedule.scan[j]! && probe.empty ? probe.i : e), 0);
  ctx.fillStyle = t >= schedule.scanStart ? lit : theme.muted;
  ctx.fillText(edgecaseText(edgecase), cols.jump, y);
}

// --- drawing: the reference's `lowest` (part 2) ------------------------------------

/** Rows of the reference's ladder: one per value `lowest` can compare, r (0) to `LAP` (6). */
const LADDER = AMOUNT + 1;

/** What the reference's `if` says about `colour` when `lowest` was `before`. */
function lowestCheck(colour: number, before: number): { text: string; hit: boolean } {
  if (colour === 0) return { text: "colour !== 0 fails", hit: false };
  if (colour < before) return { text: `${colour} < ${before} → lowest = ${colour}`, hit: true };
  return { text: `${colour} < ${before} fails`, hit: false };
}

/** `lowest` once the first `landed` colours of the program have been read. */
const lowestAt = (pass: LowestPass, landed: number) => (landed > 0 ? pass.lowestAfter[landed - 1]! : AMOUNT);

/**
 * The reference's loop as a ladder of the values `lowest` can take: r (0,
 * never taken: `colour !== 0`), o (1) to v (5), and `LAP` (6) where it starts.
 * Every colour read flashes its rung with what its `if` said; the highlight
 * is `lowest`, and it only climbs. The rungs below it can no longer win and fade.
 */
function drawLowestTable(scene: Scene, t: number, picked: number) {
  const { ctx, theme, hist, model, schedule } = scene;
  const pass = model.lowest!;
  const s = schedule.read!;
  const g = tableGeometry(hist, LADDER + 1);
  const { cols } = g;
  const landed = landedBy(s, t);
  const lowest = lowestAt(pass, landed);
  const heat = landingHeat(s, model.input, t, landed);
  const valueX = cols.block + g.rowH + 10;
  const checkX = valueX + 26;
  const tagW = 64;
  const font = fitFont(scene, ["colour !== 0 fails", "5 < 6 → lowest = 5"], g.x + g.w - tagW - checkX, clamp(g.rowH * 0.42, 9, 14));

  ctx.fillStyle = theme.muted;
  ctx.font = `11px ${theme.font}`;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillText("colour", cols.block, g.head);
  ctx.fillText("colour !== 0 && colour < lowest", checkX, g.head);

  // The highlight slides up to the new `lowest` when a colour lowers it.
  let changed = landed - 1;
  while (changed >= 0 && lowestAt(pass, changed) === pass.lowestAfter[changed]!) changed--;
  const fromRow = changed >= 0 ? lowestAt(pass, changed) : AMOUNT;
  const slide = changed >= 0 ? ease(progress(t, landAt(s, changed), landAt(s, changed) + ROW_SLIDE)) : 1;
  const to = rowRect(g, lowest);
  const y = lerp(rowRect(g, fromRow).y, to.y, slide);
  ctx.fillStyle = theme.inkTint;
  ctx.strokeStyle = theme.accent;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(to.x - 4, y - 2, to.w + 8, to.h + 4, 6);
  ctx.fill();
  ctx.stroke();
  ctx.lineWidth = 1;

  // The colour read last, and what its `if` said.
  const last = landed - 1;
  const check = last >= 0 ? lowestCheck(model.input[last]!, lowestAt(pass, last)) : undefined;

  for (let k = 0; k < LADDER; k++) {
    const row = rowRect(g, k);
    const mid = row.y + row.h / 2 + 1;
    ctx.globalAlpha = k > lowest ? 0.4 : 1;
    if (k < AMOUNT) {
      drawChip(scene, { x: cols.block, y: row.y, w: row.h, h: row.h }, k, heat[k]!);
    } else {
      // `LAP`: no colour, a full lap. Where `lowest` starts.
      ctx.strokeStyle = theme.inkSoft;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.roundRect(cols.block + 0.5, row.y + 0.5, row.h - 1, row.h - 1, Math.min(4, row.h / 4));
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = theme.muted;
      ctx.font = `700 ${Math.min(11, row.h * 0.4)}px ${theme.font}`;
      ctx.textAlign = "center";
      ctx.fillText("LAP", cols.block + row.h / 2, mid);
    }
    ctx.font = `600 ${font}px ${theme.font}`;
    ctx.textAlign = "left";
    ctx.fillStyle = k === lowest ? theme.accent : k === 0 ? theme.muted : theme.text;
    ctx.fillText(String(k), valueX, mid);

    if (check && model.input[last] === k) {
      ctx.globalAlpha = (k > lowest ? 0.4 : 1) * progress(t, landAt(s, last), landAt(s, last) + 0.2);
      ctx.fillStyle = check.hit ? theme.accent : theme.muted;
      ctx.font = `${check.hit ? "700" : "500"} ${font}px ${theme.font}`;
      ctx.fillText(check.text, checkX, mid);
    }
    ctx.globalAlpha = 1;
    if (k === lowest && slide >= 1) {
      ctx.fillStyle = theme.accent;
      ctx.font = `700 ${font}px ${theme.font}`;
      ctx.textAlign = "right";
      ctx.fillText("← lowest", g.x + g.w, mid);
    }
  }

  // The two names the formula takes. `program.length` is known before the loop.
  const foot = rowRect(g, LADDER);
  const fy = foot.y + foot.h / 2 + 1;
  ctx.strokeStyle = theme.border;
  ctx.beginPath();
  ctx.moveTo(g.x, foot.y - 3);
  ctx.lineTo(g.x + g.w, foot.y - 3);
  ctx.stroke();
  ctx.font = `600 ${font}px ${theme.font}`;
  ctx.textAlign = "left";
  ctx.fillStyle = picked > 0 ? theme.accent : theme.text;
  ctx.fillText(`program.length = ${fmt(pass.n)}`, cols.block, fy);
  ctx.textAlign = "right";
  ctx.fillText(`lowest = ${lowest}`, g.x + g.w, fy);
}

/**
 * Why `lowest` is all it needs (the reference's comment), under the ladder
 * once the program is read: every move is a full lap but the jumps between
 * colours, and together they fall short of a lap by `LAP - lowest`. During
 * the sum it gives way to the logged formula, with its values.
 */
function drawLowestCaption(scene: Scene, t: number) {
  const { ctx, theme, model, schedule, width, height } = scene;
  const pass = model.lowest!;
  const back = AMOUNT - pass.lowest;
  const y = (k: number, font: number) => height - PAD - FORMULA_SPACE + 18 + k * (font + 7);

  // During the sum: the logged formula, with its values under the names.
  const formula = progress(t, schedule.sumStart - 0.3, schedule.sumStart);
  if (formula > 0) {
    const lines = ["program.length * LAP - (LAP - lowest)", `${fmt(pass.n)} × ${AMOUNT} − (${AMOUNT} − ${pass.lowest})`];
    const font = fitFont(scene, lines, width - 2 * PAD, 13);
    ctx.globalAlpha = formula;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    lines.forEach((line, k) => {
      ctx.font = `${k === 1 ? "600" : "400"} ${font}px ${theme.font}`;
      ctx.fillStyle = k === 1 ? theme.accent : theme.muted;
      ctx.fillText(line, width / 2, y(k + 1, font));
    });
    ctx.globalAlpha = 1;
    return;
  }

  const alpha = progress(t, schedule.scanStart, schedule.scanStart + 0.4);
  if (alpha <= 0) return;

  const lines = [
    "A full lap is the longest move: the robot uses up its color, then steps back to the one behind it.",
    "Every move is a lap except the jumps between colors, and all together they fall short by LAP − lowest.",
    back > 0
      ? `lowest = ${pass.lowest} (${COLORS[pass.lowest]}): ${fmt(pass.n)} laps, ${back} sector${back === 1 ? "" : "s"} short.`
      : `lowest stayed LAP: only r, so every move is a full lap.`,
  ];
  const font = fitFont(scene, lines, width - 2 * PAD, 12);
  ctx.globalAlpha = alpha;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  lines.forEach((line, k) => {
    ctx.font = `${k === 2 ? "600" : "400"} ${font}px ${theme.font}`;
    ctx.fillStyle = k === 2 ? theme.accent : theme.muted;
    ctx.fillText(line, width / 2, y(k, font));
  });
  ctx.globalAlpha = 1;
}

// --- drawing: Joel's simulation (part 2) ---------------------------------------------

/** Joel's `instructions` as a grid of chips, in reading order, sized to hold the whole input. */
interface GridGeometry {
  x: number;
  y: number;
  w: number;
  cols: number;
  /** Slot size, gap included. */
  pitch: number;
  /** Chip size. */
  cell: number;
  /** y of the header line. */
  head: number;
  /** y of the footer line. */
  foot: number;
}

function gridGeometry(hist: Rect, n: number): GridGeometry {
  const head = hist.y + 8;
  const top = hist.y + 22;
  const foot = hist.y + hist.h - 24;
  const h = Math.max(20, foot - 16 - top);
  let pitch = Math.max(2, Math.min(36, Math.floor(Math.sqrt((hist.w * h) / Math.max(1, n)))));
  while (pitch > 2 && Math.floor(hist.w / pitch) * Math.floor(h / pitch) < n) pitch--;
  const cols = Math.max(1, Math.min(n, Math.floor(hist.w / pitch)));
  const gap = pitch >= 16 ? 4 : pitch >= 6 ? 1 : 0;
  const w = cols * pitch - gap;
  return { x: hist.x + (hist.w - w) / 2, y: top, w, cols, pitch, cell: pitch - gap, head, foot };
}

const slotRect = (g: GridGeometry, slot: number): Rect => ({
  x: g.x + (slot % g.cols) * g.pitch,
  y: g.y + Math.floor(slot / g.cols) * g.pitch,
  w: g.cell,
  h: g.cell,
});

/** Where Joel's replay is at `t`. */
interface SimState {
  /** The move running; `steps.length` once the string is empty. Earlier moves' gaps are closed. */
  k: number;
  /** The probe being tried (its ranking is `j + 1`), -1 when none is. */
  j: number;
  /** 0 to 1 through the probe's `indexOf`; 1 once it returned. */
  scan: number;
  /** The hit has been read out of the string (`charAt`): it flies, then its gap closes. */
  lifted: boolean;
  /** 0 to 1: `deleteCharAt` closing the gap. */
  close: number;
}

function simState(scene: Scene, t: number): SimState {
  const times = scene.schedule.sim!;
  const steps = scene.model.sim!.steps;
  if (t >= times.end) return { k: steps.length, j: -1, scan: 0, lifted: false, close: 0 };
  const k = lastAtOrBefore(times.start, t);
  if (k < 0) return { k: 0, j: -1, scan: 0, lifted: false, close: 0 };
  if (t < times.liftAt[k]!) {
    const probe = times.probe[k]!;
    const j = Math.min(steps[k]!.probes.length - 1, Math.floor((t - times.start[k]!) / probe));
    const at = times.start[k]! + j * probe;
    return { k, j, scan: progress(t, at, at + probe * SCAN_SHARE), lifted: false, close: 0 };
  }
  return { k, j: -1, scan: 1, lifted: true, close: ease(progress(t, times.closeAt[k]!, times.closeAt[k]! + times.close)) };
}

/** `instructions.length()` at `st`: one less once the gap has closed. */
function simRemaining(scene: Scene, st: SimState): number {
  const step = scene.model.sim!.steps[st.k];
  return step ? step.length - (st.close >= 1 ? 1 : 0) : 0;
}

/**
 * Joel's `charAtMaxDistanceAtRanking` on the tape row: for the current colour,
 * ranking 1 (the same colour, +6) to 6 (+1). The rankings tried are crossed
 * out when `indexOf` returned -1; the hit turns solid.
 */
function drawRankings(scene: Scene, t: number, st: SimState) {
  const { ctx, theme, tape, model, schedule } = scene;
  const steps = model.sim!.steps;
  const times = schedule.sim!;
  const step = steps[st.k];

  ctx.fillStyle = theme.muted;
  ctx.font = `11px ${theme.font}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText("RANKING", PAD, tape.y + tape.h / 2);

  // Once the move lands, `currentPosIdx` is the new colour: the next move's rankings.
  const landed = step !== undefined && t >= times.landAt[st.k]!;
  const from = !step ? (steps.at(-1)?.color ?? 0) : landed ? step.color : step.from;
  const tried = step && !landed ? (st.lifted ? step.probes.length : st.j + 1) : 0;
  for (let r = 1; r <= AMOUNT; r++) {
    const color = (from - r + AMOUNT + 1) % AMOUNT;
    const rect: Rect = { x: tape.x + (r - 1) * tape.pitch, y: tape.y, w: tape.w, h: tape.h };
    const probe = r <= tried ? step!.probes[r - 1] : undefined;
    const current = !st.lifted && r - 1 === st.j;
    const known = probe !== undefined && (!current || st.scan >= 1);
    const missed = known && probe.pos === -1;
    const hit = known && probe.pos !== -1;
    drawChip(scene, rect, color, hit ? 1 : current ? 0.3 : 0, missed ? 0.4 : 1);
    if (missed) {
      ctx.strokeStyle = theme.muted;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(rect.x + 4, rect.y + 4);
      ctx.lineTo(rect.x + rect.w - 4, rect.y + rect.h - 4);
      ctx.stroke();
    }
    if (current) {
      ctx.strokeStyle = theme.accent;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(rect.x - 3, rect.y - 3, rect.w + 6, rect.h + 6, 6);
      ctx.stroke();
    }
    ctx.lineWidth = 1;
    const lit = current || hit;
    ctx.fillStyle = lit ? theme.accent : theme.muted;
    ctx.font = `${lit ? "700 " : ""}10px ${theme.font}`;
    ctx.textAlign = "center";
    ctx.fillText(String(r), rect.x + rect.w / 2, rect.y - 9);
    ctx.fillText(`+${AMOUNT + 1 - r}`, rect.x + rect.w / 2, rect.y + rect.h + 10);
  }
}

/**
 * `instructions`: what is left of the string, in reading order. `indexOf`
 * scans it from the start as a band (to the hit, or all of it for -1); the hit
 * leaves a hole when it flies off, and `deleteCharAt` closes it.
 */
function drawSimGrid(scene: Scene, st: SimState) {
  const { ctx, theme, hist, model } = scene;
  const sim = model.sim!;
  const n = model.input.length;
  const g = gridGeometry(hist, n);
  const step = sim.steps[st.k];
  const probe = step && st.j >= 0 ? step.probes[st.j]! : undefined;
  // The texts above and below get some room even when the grid is narrow (a short input).
  const right = Math.max(g.x + g.w, Math.min(hist.x + hist.w, g.x + 300));

  ctx.font = `11px ${theme.font}`;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillStyle = theme.muted;
  ctx.fillText("instructions", g.x, g.head);
  // What runs on the string: `indexOf` (and what it returned), then `deleteCharAt`.
  ctx.textAlign = "right";
  if (probe) {
    const asked = `indexOf('${COLORS[probe.color]}')`;
    ctx.font = `${st.scan >= 1 ? "700 " : ""}11px ${theme.font}`;
    ctx.fillStyle = st.scan < 1 ? theme.text : probe.pos === -1 ? theme.muted : theme.accent;
    ctx.fillText(st.scan >= 1 ? `${asked} = ${probe.pos}` : asked, right, g.head);
  } else if (step && st.lifted && st.close > 0) {
    ctx.font = `700 11px ${theme.font}`;
    ctx.fillStyle = theme.accent;
    ctx.fillText(`deleteCharAt(${step.pos})`, right, g.head);
  }

  // The band `indexOf` has covered: whole rows, then part of the last one.
  if (probe && step) {
    const reach = probe.pos >= 0 ? probe.pos + 1 : step.length;
    const covered = st.scan * reach;
    ctx.fillStyle = st.scan >= 1 && probe.pos === -1 ? theme.border : theme.inkSoft;
    for (let row = 0; row * g.cols < covered; row++) {
      const cells = Math.min(g.cols, covered - row * g.cols);
      ctx.beginPath();
      ctx.roundRect(g.x - 2, g.y + row * g.pitch - 2, cells * g.pitch - (g.pitch - g.cell) + 4, g.cell + 4, 4);
      ctx.fill();
    }
  }

  let slot = 0;
  for (let i = 0; i < n; i++) {
    const at = sim.removedAt[i]!;
    // Deleted by an earlier move.
    if (at < st.k) continue;
    if (at === st.k && st.lifted) {
      // The hole the hit left, until its gap closes.
      const rect = slotRect(g, slot);
      if (st.close < 1 && g.cell >= 6) {
        ctx.globalAlpha = 1 - st.close;
        ctx.strokeStyle = theme.accent;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.roundRect(rect.x + 0.5, rect.y + 0.5, rect.w - 1, rect.h - 1, Math.min(4, rect.h / 4));
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.globalAlpha = 1;
      }
      slot++;
      continue;
    }
    // Everything after the hole moves back one slot as it closes.
    const shift = st.lifted && i > step!.index ? st.close : 0;
    const rect = shift > 0 ? lerpRect(slotRect(g, slot), slotRect(g, slot - 1), shift) : slotRect(g, slot);
    drawChip(scene, rect, model.input[i]!, 0);
    slot++;
  }

  // What `indexOf` found, ringed until it is read out.
  if (probe && probe.pos >= 0 && st.scan >= 1) {
    const rect = slotRect(g, probe.pos);
    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(rect.x - 2, rect.y - 2, rect.w + 4, rect.h + 4, 5);
    ctx.stroke();
    ctx.lineWidth = 1;
  }

  const y = g.foot;
  ctx.strokeStyle = theme.border;
  ctx.beginPath();
  ctx.moveTo(g.x, y - 12);
  ctx.lineTo(right, y - 12);
  ctx.stroke();
  ctx.font = `600 12px ${theme.font}`;
  ctx.textAlign = "left";
  ctx.fillStyle = theme.text;
  ctx.fillText(`instructions.length() = ${fmt(simRemaining(scene, st))}`, g.x, y);
}

/** The hit, from its slot in the grid to its sector, while the needle turns there. */
function drawSimFlying(scene: Scene, t: number, st: SimState) {
  const { hist, model, schedule, wheel, chip } = scene;
  const step = model.sim!.steps[st.k];
  const times = schedule.sim!;
  if (!step || !st.lifted || t >= times.landAt[st.k]!) return;
  const p = ease(progress(t, times.liftAt[st.k]!, times.landAt[st.k]!));
  const start = slotRect(gridGeometry(hist, model.input.length), step.pos);
  const rect = lerpRect(start, sectorPoint(wheel, step.color, chip * 0.7), p);
  rect.y -= Math.sin(Math.PI * p) * ARC;
  drawChip(scene, rect, step.color, 1, 1 - progress(p, 0.8, 1));
}

// --- drawing: the sum ----------------------------------------------------------------

interface Term {
  text: string;
  w: number;
}

/** Where part 1's `j`-th card starts: on its column's label. */
function termOrigin(scene: Scene, j: number, w: number): Rect {
  const { hist, model, maxDistance } = scene;
  const g = histGeometry(hist, maxDistance);
  const left = columnLeft(g, termsOf(model.walk!)[j]!);
  return { x: left + g.boxW / 2 - w / 2, y: g.base, w, h: g.labelH };
}

function drawFormula(scene: Scene, t: number) {
  const { ctx, theme, model, schedule, width, height } = scene;
  if (termTexts(model).length === 0) return;
  const panelAlpha = progress(t, schedule.sumStart - 0.3, schedule.sumStart);
  if (panelAlpha <= 0) return;

  const opW = 26;
  let font = 14;
  let tagH = 32;
  const result = fmt(model.total);
  const texts = termTexts(model);
  const measure = () => {
    ctx.font = `700 ${font}px ${theme.font}`;
    const terms: Term[] = texts.map((text) => ({ text, w: ctx.measureText(text).width + font * 1.3 }));
    ctx.font = `700 ${font + 6}px ${theme.font}`;
    const resultW = ctx.measureText(result).width;
    const total = terms.reduce((sum, term) => sum + term.w + opW, 0) + resultW;
    return { terms, total };
  };
  let { terms, total } = measure();
  // Narrow canvas: shrink everything until it fits.
  const room = width - 2 * PAD - 40;
  if (total > room) {
    const s = room / total;
    font = Math.max(8, font * s);
    tagH = Math.max(20, tagH * s);
    ({ terms, total } = measure());
  }
  const x0 = (width - total) / 2;
  const y = height - PAD - tagH - 12;

  ctx.globalAlpha = panelAlpha * 0.92;
  ctx.fillStyle = theme.surface;
  ctx.strokeStyle = theme.border;
  ctx.beginPath();
  ctx.roundRect(x0 - 20, y - 12, total + 40, tagH + 24, 10);
  ctx.fill();
  ctx.stroke();
  ctx.globalAlpha = 1;

  let x = x0;
  terms.forEach((term, j) => {
    const fadeStart = schedule.sumStart + j * TAG_STAGGER;
    const flyStart = fadeStart + TAG_FADE;
    const fade = progress(t, fadeStart, flyStart);
    const target: Rect = { x, y, w: term.w, h: tagH };
    x += term.w + opW;
    if (fade <= 0) return;
    const p = ease(progress(t, flyStart, flyStart + TAG_FLY));

    // Starts as a card on its column's label (or row) and flies into the sum.
    const start = termOrigin(scene, j, term.w);
    const rect = lerpRect(start, target, p);
    rect.y -= Math.sin(Math.PI * p) * ARC;
    // What it comes from dissolves first, then the card shows up there: they never mix.
    const cover = progress(fade, 0, 0.5);
    const show = progress(fade, 0.5, 1);
    ctx.beginPath();
    ctx.roundRect(rect.x, rect.y, rect.w, rect.h, Math.min(4, rect.h / 3));
    ctx.globalAlpha = cover;
    ctx.fillStyle = theme.surface;
    ctx.fill();
    ctx.globalAlpha = show;
    ctx.fillStyle = theme.accent;
    ctx.fill();
    ctx.fillStyle = theme.onAccent;
    ctx.font = `700 ${lerp(Math.min(12, font), font, p)}px ${theme.font}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(term.text, rect.x + rect.w / 2, rect.y + rect.h / 2 + 1);
    ctx.globalAlpha = 1;

    if (p >= 1) {
      ctx.fillStyle = theme.muted;
      ctx.font = `${font + 6}px ${theme.font}`;
      ctx.fillText(j < terms.length - 1 ? "+" : "=", target.x + term.w + opW / 2, y + tagH / 2);
    }
  });

  const resultAlpha = progress(t, schedule.mulEnd, schedule.resultEnd);
  if (resultAlpha > 0) {
    ctx.globalAlpha = resultAlpha;
    ctx.fillStyle = theme.accent;
    ctx.font = `700 ${font + 6}px ${theme.font}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(result, x, y + tagH / 2 + 1);
    ctx.globalAlpha = 1;
  }
}

// --- wheel state at time t -------------------------------------------------------------

function emptyHeat() {
  return new Array<number>(AMOUNT).fill(0);
}

/** Sectors lit by the chips of `s` that landed less than `LAND_GLOW` ago. */
function landingHeat(s: Stream, moves: number[], t: number, landed: number): number[] {
  const heat = emptyHeat();
  for (let i = landed - 1; i >= 0 && t - landAt(s, i) < LAND_GLOW; i--) {
    const h = 1 - (t - landAt(s, i)) / LAND_GLOW;
    heat[moves[i]!] = Math.max(heat[moves[i]!]!, h);
  }
  return heat;
}

/** Part 1: the needle walking the moves, with its trails and the hub. */
function walkWheel(scene: Scene, t: number, landed: number): WheelState {
  const { model, schedule, theme } = scene;
  const s = schedule.walk!;
  const w = model.walk!;
  const before = landed > 0 ? w.sumAfter[landed - 1]! : 0;
  const trails: WheelState["trails"] = [];
  let steps = before;
  let hub: WheelState["hub"] = {
    text: COLORS[landed > 0 ? w.moves[landed - 1]! : 0]!,
    color: theme.hues[landed > 0 ? w.moves[landed - 1]! : 0]!.text,
    alpha: 1,
  };

  // The previous turn fades out...
  if (landed > 0) {
    const glow = 1 - (t - landAt(s, landed - 1)) / LAND_GLOW;
    if (glow > 0) {
      const d = w.distance[landed - 1]!;
      trails.push({ from: before - d, to: before, alpha: glow });
      hub = { text: `+${d}`, color: theme.accent, alpha: 1 };
    }
  }
  // ...while the next one turns.
  if (landed < w.moves.length) {
    const end = landAt(s, landed);
    const p = ease(progress(t, end - s.sweep, end));
    if (p > 0) {
      const d = w.distance[landed]!;
      steps = before + p * d;
      trails.push({ from: before, to: steps, alpha: 1 });
      hub = { text: `+${d}`, color: theme.accent, alpha: 1 };
    }
  }

  return { steps, heat: landingHeat(s, w.moves, t, landed), trails, hub };
}

/** Part 2 while counting: the needle rests on red and the sectors fill up. */
function countWheel(scene: Scene, t: number): WheelState {
  const { model, schedule, theme, maxColor } = scene;
  const s = schedule.count!;
  const landed = landedBy(s, t);
  const counts = new Array<number>(AMOUNT).fill(0);
  for (let i = 0; i < landed; i++) counts[model.input[i]!]!++;
  return {
    steps: 0,
    heat: landingHeat(s, model.input, t, landed),
    fill: counts.map((c) => c / maxColor),
    counts: counts.map((c) => (c > 0 ? c : undefined)),
    trails: [],
    hub: { text: COLORS[0]!, color: theme.hues[0]!.text, alpha: 1 },
    // Hidden while it has nothing to do; it shows up for the ordering.
    needle: progress(t, s.end, schedule.orderStart),
  };
}

/** Part 2 while ordering: blocks leave, the ghost needle probes, the needle jumps. */
function orderWheel(scene: Scene, t: number): WheelState {
  const { model, schedule, theme, maxColor } = scene;
  const counts = model.count!.counts;
  const fill = counts.map((c) => c / maxColor);
  const shown: (number | undefined)[] = counts.map((c) => (c > 0 ? c : undefined));
  const gone = counts.map((c): number => (c > 0 ? 0 : 1));
  const heat = emptyHeat();
  let steps = 0;
  let pos = 0;
  let probe: WheelState["probe"];
  const trails: WheelState["trails"] = [];

  model.order!.forEach((step, k) => {
    const times = schedule.order[k]!;
    if (t < times.pushAt) return;
    pos = step.pos;
    const p = ease(progress(t, times.pushAt, times.pushAt + PUSH));
    fill[step.pos] = (counts[step.pos]! / maxColor) * (1 - p);
    if (p >= 1) shown[step.pos] = undefined;
    heat[step.pos] = Math.max(heat[step.pos]!, 1 - progress(t, times.pushAt + 0.3, times.pushAt + PUSH));

    step.probes.forEach((pr, j) => {
      const at = times.probeAt[j]!;
      if (t >= at && t < at + PROBE) {
        probe = { color: pr.possible, found: pr.found, alpha: 1 - 0.5 * progress(t, at + PROBE * 0.6, at + PROBE) };
      }
    });
    // The found colour stays ringed until the needle gets there.
    const hit = step.probes.at(-1);
    if (hit?.found && t >= times.probeAt.at(-1)! + PROBE && t < times.moveAt + MOVE) {
      probe = { color: hit.possible, found: true, alpha: 1 - progress(t, times.moveAt, times.moveAt + MOVE) };
    }

    gone[step.pos] = progress(t, times.deleteAt, times.deleteAt + DELETE);
    if (step.next !== -1) {
      const d = step.probes.at(-1)!.distance;
      const q = ease(progress(t, times.moveAt, times.moveAt + MOVE));
      if (q > 0 && q < 1) trails.push({ from: steps, to: steps + q * d, alpha: 1 });
      steps += q * d;
      if (q >= 1) pos = step.next;
    }
  });

  // Back to red for the sum, and every sector comes back.
  const back = ease(progress(t, schedule.returnStart, schedule.returnStart + RETURN));
  if (back > 0) {
    const target = Math.ceil(steps / AMOUNT - 1e-9) * AMOUNT;
    steps = lerp(steps, target, back);
    for (let k = 0; k < AMOUNT; k++) gone[k] = gone[k]! * (1 - back);
    pos = back >= 1 ? 0 : pos;
  }

  return {
    steps,
    heat,
    fill,
    counts: shown,
    gone,
    trails,
    probe,
    hub: { text: COLORS[pos]!, color: theme.hues[pos]!.text, alpha: 1 },
  };
}

/**
 * Part 2 while summing: per row, one lap of the needle stands for the colour's
 * `amount` full turns, then it jumps `d` sectors to the next colour.
 */
function sumWheel(scene: Scene, t: number): WheelState {
  const { model, schedule, theme } = scene;
  const heat = emptyHeat();
  const counts: (number | undefined)[] = new Array<number | undefined>(AMOUNT).fill(undefined);
  const trails: WheelState["trails"] = [];
  // Angles only matter modulo a lap, so the sum starts from 0 (red).
  let steps = 0;
  let hub: WheelState["hub"] = { text: COLORS[0]!, color: theme.hues[0]!.text, alpha: 1 };

  model.groups!.forEach((group, k) => {
    const times = schedule.rows[k]!;
    if (t < times.lapAt) return;
    const lapEnd = times.lapAt + LAP_SPIN;
    if (t < times.endAt) counts[group.pos] = group.amount;

    const lap = ease(progress(t, times.lapAt, lapEnd));
    if (lap < 1) {
      trails.push({ from: steps, to: steps + lap * AMOUNT, alpha: 1 });
      hub = { text: `+${fmt(group.laps)}`, color: theme.accent, alpha: 1 };
    } else if (t < lapEnd + LAND_GLOW) {
      const glow = 1 - (t - lapEnd) / LAND_GLOW;
      trails.push({ from: steps, to: steps + AMOUNT, alpha: glow });
      hub = { text: `+${fmt(group.laps)}`, color: theme.accent, alpha: 1 };
    } else {
      hub = { text: COLORS[group.pos]!, color: theme.hues[group.pos]!.text, alpha: 1 };
    }
    heat[group.pos] = Math.max(heat[group.pos]!, 1 - Math.abs(t - lapEnd) / LAND_GLOW);
    steps += lap * AMOUNT;
    if (group.next === -1 || t < times.jumpAt) return;

    const jumpEnd = times.jumpAt + JUMP_SPIN;
    const jump = ease(progress(t, times.jumpAt, jumpEnd));
    const saved = `−${-group.correction}`;
    if (jump < 1) {
      trails.push({ from: steps, to: steps + jump * group.distance, alpha: 1 });
      hub = { text: saved, color: theme.accent, alpha: 1 };
    } else if (t < jumpEnd + LAND_GLOW) {
      trails.push({ from: steps, to: steps + group.distance, alpha: 1 - (t - jumpEnd) / LAND_GLOW });
      hub = { text: saved, color: theme.accent, alpha: 1 };
    } else {
      hub = { text: COLORS[group.next]!, color: theme.hues[group.next]!.text, alpha: 1 };
    }
    if (jump >= 1) heat[group.next] = Math.max(heat[group.next]!, 1 - (t - jumpEnd) / LAND_GLOW);
    steps += jump * group.distance;
  });

  return { steps, heat, counts, trails, hub };
}

/**
 * The alternative's sum, one term at a time: a lap for the `n − 1` full turns,
 * one sector for the first step, then the skipped sectors (if any). The answer
 * lights up at `answerAt`.
 */
function altSumTimes(sumStart: number, edgecase: number) {
  const lapAt = sumStart + 0.3;
  const lapEnd = lapAt + LAP_SPIN;
  const stepAt = lapEnd + 0.25;
  const stepEnd = stepAt + 0.45;
  const skipAt = stepEnd + 0.25;
  const skipEnd = edgecase > 0 ? skipAt + JUMP_SPIN : stepEnd;
  return { lapAt, lapEnd, stepAt, stepEnd, skipAt, skipEnd, answerAt: skipEnd + 0.3 };
}

/**
 * The alternative after counting: a ghost needle looks clockwise from o for
 * the first colour that appears (missing ones are crossed out). For the sum,
 * the needle walks the formula's terms: a lap for the `n − 1` full turns, one
 * sector, then the skipped ones, to that colour.
 */
function altWheel(scene: Scene, t: number): WheelState {
  const { model, schedule, theme, maxColor } = scene;
  const alt = model.alt!;
  const counts = model.count!.counts;
  const gone = emptyHeat();
  const times = altSumTimes(schedule.sumStart, alt.edgecase);
  const moves = [
    { at: times.lapAt, end: times.lapEnd, from: 0, d: AMOUNT, text: `+${fmt((alt.n - 1) * AMOUNT)}` },
    { at: times.stepAt, end: times.stepEnd, from: AMOUNT, d: 1, text: "+1" },
    { at: times.skipAt, end: times.skipEnd, from: AMOUNT + 1, d: alt.edgecase, text: `+${alt.edgecase}` },
  ].filter((move) => move.d > 0);
  let steps = 0;
  const trails: WheelState["trails"] = [];
  const heat = emptyHeat();
  let hub: WheelState["hub"] = { text: COLORS[0]!, color: theme.hues[0]!.text, alpha: 1 };
  for (const move of moves) {
    if (t < move.at) break;
    const p = ease(progress(t, move.at, move.end));
    steps = move.from + p * move.d;
    const to = (move.from + move.d) % AMOUNT;
    const landed = Math.max(0, t - move.end);
    if (landed < LAND_GLOW) {
      // What this term adds, while the needle walks it and just after.
      trails.push({ from: move.from, to: steps, alpha: 1 - landed / LAND_GLOW });
      hub = { text: move.text, color: theme.accent, alpha: 1 };
    } else {
      hub = { text: COLORS[to]!, color: theme.hues[to]!.text, alpha: 1 };
    }
    if (p >= 1) heat[to] = Math.max(heat[to]!, 1 - landed / LAND_GLOW);
  }
  if (t >= times.answerAt) hub = { text: fmt(model.total), color: theme.accent, alpha: 1 };
  // The ring on the colour it ends on goes once the needle gets there.
  const last = moves.at(-1)!;
  const ring = 1 - ease(progress(t, last.at, last.end));

  let probe: WheelState["probe"];
  const marks: WheelState["marks"] = [];
  alt.probes.forEach((pr, j) => {
    const at = schedule.scan[j]!;
    if (t < at) return;
    if (pr.empty) gone[pr.i] = progress(t, at + SCAN * 0.5, at + SCAN);
    if (t < at + SCAN) {
      probe = { color: pr.i, found: !pr.empty, alpha: 1 - 0.5 * progress(t, at + SCAN * 0.6, at + SCAN) };
    } else {
      // Once looked at, it stays marked: the crosses are the skipped colours.
      marks.push({ color: pr.i, found: !pr.empty, alpha: pr.empty ? 1 : ring });
    }
  });

  return {
    steps,
    heat,
    fill: counts.map((count) => count / maxColor),
    counts: counts.map((count) => (count > 0 ? count : undefined)),
    gone,
    trails,
    probe,
    marks,
    hub,
    // Hidden while only the ghost needle looks around; it shows up for its lap.
    needle: progress(t, schedule.sumStart - 0.4, times.lapAt),
  };
}

/**
 * The reference: while it reads the program, chips land in their sectors and
 * `lowest` is ringed (nothing while it is still `LAP`); the needle stays
 * hidden, as nothing is walked. For the formula it laps once for
 * `program.length * LAP`, then turns back `LAP - lowest` sectors, onto `lowest`.
 */
function lowestWheel(scene: Scene, t: number): WheelState {
  const { model, schedule, theme } = scene;
  const pass = model.lowest!;
  const s = schedule.read!;
  const times = schedule.lowest!;
  const landed = landedBy(s, t);
  const lowest = lowestAt(pass, landed);
  const heat = landingHeat(s, model.input, t, landed);
  const trails: WheelState["trails"] = [];
  const back = AMOUNT - pass.lowest;
  let steps = 0;
  let hub: WheelState["hub"] = { text: COLORS[0]!, color: theme.hues[0]!.text, alpha: 1 };

  if (t >= times.lapAt) {
    const lap = ease(progress(t, times.lapAt, times.lapEnd));
    if (back === 0 || t < times.backAt) {
      steps = lap * AMOUNT;
      const glow = 1 - Math.max(0, t - times.lapEnd) / LAND_GLOW;
      if (glow > 0) {
        trails.push({ from: 0, to: steps, alpha: glow });
        hub = { text: `+${fmt(pass.n * AMOUNT)}`, color: theme.accent, alpha: 1 };
      }
      if (lap >= 1) heat[0] = Math.max(heat[0]!, glow);
    } else {
      const q = ease(progress(t, times.backAt, times.backEnd));
      steps = AMOUNT - q * back;
      const glow = 1 - Math.max(0, t - times.backEnd) / LAND_GLOW;
      if (glow > 0) {
        trails.push({ from: AMOUNT, to: steps, alpha: glow, back: true });
        hub = { text: `−${back}`, color: theme.accent, alpha: 1 };
      } else {
        hub = { text: COLORS[pass.lowest]!, color: theme.hues[pass.lowest]!.text, alpha: 1 };
      }
      if (q >= 1) heat[pass.lowest] = Math.max(heat[pass.lowest]!, glow);
    }
  }
  if (t >= times.answerAt) hub = { text: fmt(model.total), color: theme.accent, alpha: 1 };

  // `lowest` stays ringed until the needle gets back to it.
  const marks: WheelState["marks"] =
    lowest < AMOUNT ? [{ color: lowest, found: true, alpha: 1 - ease(progress(t, times.backAt, times.backEnd)) }] : [];
  return { steps, heat, trails, marks, hub, needle: progress(t, schedule.sumStart - 0.4, times.lapAt) };
}

/**
 * Joel's robot: the needle turns to each hit as it lands (a full lap for the
 * same colour), the ranking being tried is a dashed ghost needle (marked once
 * `indexOf` answers), and a colour with nothing left in the string goes dashed.
 */
function simWheel(scene: Scene, t: number, st: SimState): WheelState {
  const { model, schedule, theme } = scene;
  const steps = model.sim!.steps;
  const times = schedule.sim!;
  const landed = lastAtOrBefore(times.landAt, t) + 1;
  const before = landed > 0 ? steps[landed - 1]!.totalAfter : 0;
  const current = landed > 0 ? steps[landed - 1]!.color : 0;
  const trails: WheelState["trails"] = [];
  const heat = emptyHeat();
  let needle = before;
  let hub: WheelState["hub"] = { text: COLORS[current]!, color: theme.hues[current]!.text, alpha: 1 };

  // The previous turn fades out...
  if (landed > 0) {
    const glow = 1 - (t - times.landAt[landed - 1]!) / LAND_GLOW;
    if (glow > 0) {
      const d = steps[landed - 1]!.distance;
      trails.push({ from: before - d, to: before, alpha: glow });
      hub = { text: `+${d}`, color: theme.accent, alpha: 1 };
      heat[current] = glow;
    }
  }
  // ...while the next one turns.
  if (landed < steps.length) {
    const end = times.landAt[landed]!;
    const p = ease(progress(t, end - times.sweep, end));
    if (p > 0) {
      const d = steps[landed]!.distance;
      needle = before + p * d;
      trails.push({ from: before, to: needle, alpha: 1 });
      hub = { text: `+${d}`, color: theme.accent, alpha: 1 };
    }
  }

  let probe: WheelState["probe"];
  const step = steps[st.k];
  if (step && st.j >= 0) {
    const pr = step.probes[st.j]!;
    probe = { color: pr.color, found: pr.pos !== -1, pending: st.scan < 1, alpha: 1 };
  } else if (step && st.lifted && t < times.landAt[st.k]!) {
    // The hit stays ringed until the chip gets there.
    probe = { color: step.color, found: true, alpha: 1 - progress(t, times.liftAt[st.k]!, times.landAt[st.k]!) };
  }
  // Every sector comes back for the answer.
  const back = 1 - progress(t, times.end, schedule.sumStart);
  const gone = times.lastOf.map((k) => back * (k < 0 ? 1 : progress(t, times.closeAt[k]!, times.closeAt[k]! + times.close)));
  return { steps: needle, heat, trails, hub, probe, gone };
}

// --- frame ---------------------------------------------------------------------------

function draw(scene: Scene, t: number) {
  const { ctx, width, height, model, schedule } = scene;
  ctx.clearRect(0, 0, width, height);
  const picked = progress(t, schedule.sumStart - 0.4, schedule.sumStart + 0.2);

  if (model.sim) {
    // Joel's: the robot moves one hit at a time, deleting it from the string.
    const st = simState(scene, t);
    drawRankings(scene, t, st);
    drawCounter(scene, `${fmt(simRemaining(scene, st))} LEFT`);
    const wheel = simWheel(scene, t, st);
    if (t >= schedule.sumStart) wheel.hub = { text: fmt(model.total), color: scene.theme.accent, alpha: 1 };
    drawWheel(scene, wheel, 1 - 0.4 * picked);
    drawSimGrid(scene, st);
    drawSum(scene, t);
    drawSimFlying(scene, t, st);
  } else if (model.lowest) {
    // The reference: read the program for `lowest`, then the formula.
    const s = schedule.read!;
    drawTape(scene, t, s, model.input, "PROGRAM →");
    drawCounter(scene, `${fmt(spawnedBy(s, t))} READ`);
    drawWheel(scene, lowestWheel(scene, t), 1 - 0.4 * picked);
    drawLowestTable(scene, t, picked);
    drawLowestCaption(scene, t);
    drawSum(scene, t);
    drawFlying(scene, t, s, model.input);
  } else if (model.alt) {
    // Part 2's alternative: count, find the edge case, then the formula.
    const c = schedule.count!;
    if (t < schedule.scanStart) {
      drawTape(scene, t, c, model.input, "INPUT →");
      drawCounter(scene, `${fmt(spawnedBy(c, t))} MOVES`);
      drawWheel(scene, countWheel(scene, t), 1 - 0.4 * picked);
    } else {
      drawTape(scene, t, undefined, [], "INPUT →");
      drawCounter(scene, `${fmt(model.input.length)} MOVES`);
      drawWheel(scene, altWheel(scene, t), 1 - 0.4 * picked);
    }
    drawCountTable(scene, t, picked);
    drawEdgeCaption(scene, t);
    drawSum(scene, t);
    if (t < schedule.scanStart) drawFlying(scene, t, c, model.input);
  } else if (model.groups) {
    // Part 2: count, order, then sum row by row.
    const c = schedule.count!;
    let wheel: WheelState;
    if (t < schedule.orderStart) {
      drawTape(scene, t, c, model.input, "INPUT →");
      const distinct = model.count!.firstOf.filter((i) => i >= 0 && i < spawnedBy(c, t)).length;
      drawCounter(scene, `${distinct} COLORS`);
      wheel = countWheel(scene, t);
    } else if (t < schedule.returnStart) {
      drawTape(scene, t, undefined, [], "INPUT →");
      const rows = schedule.order.filter((times) => t >= times.pushAt + PUSH).length;
      drawCounter(scene, `${rows} ROWS`);
      wheel = orderWheel(scene, t);
    } else {
      drawTape(scene, t, undefined, [], "INPUT →");
      drawCounter(scene, `${model.groups.length} ROWS`);
      wheel = t < schedule.rows[0]!.lapAt ? orderWheel(scene, t) : sumWheel(scene, t);
      // The answer, as in the alternative's hub.
      if (t >= schedule.sumStart) wheel.hub = { text: fmt(model.total), color: scene.theme.accent, alpha: 1 };
    }
    drawWheel(scene, wheel, 1 - 0.4 * picked);
    drawTable(scene, t, t >= schedule.orderStart ? 1 : 0.35);
    drawSum(scene, t);
    if (t < schedule.orderStart) drawFlying(scene, t, c, model.input);
  } else {
    const s = schedule.walk!;
    const moves = model.walk!.moves;
    const landed = landedBy(s, t);
    drawTape(scene, t, s, moves, "INPUT →");
    drawCounter(scene, `${walkCodeOf(model.variant).counter} ${fmt(landed > 0 ? model.walk!.sumAfter[landed - 1]! : 0)}`);
    drawWheel(scene, walkWheel(scene, t, landed), 1 - 0.4 * picked);
    drawHistogram(scene, t, landed, 1, picked);
    drawFlying(scene, t, s, moves);
  }

  drawFormula(scene, t);
  scene.status(statusAt(scene, t));
}

function statusAt(scene: Scene, t: number): string {
  const { model, schedule } = scene;
  if (t >= schedule.mulEnd) return `Answer: ${fmt(model.total)}`;
  if (t >= schedule.sumStart) {
    if (model.alt) {
      const end = altEnd(model.alt);
      const plural = end.sectors === 1 ? "" : "s";
      return `${fmt(model.alt.n - 1)} full laps, then ${end.sectors} sector${plural} on to ${COLORS[end.color]}`;
    }
    if (model.lowest) {
      const back = AMOUNT - model.lowest.lowest;
      const laps = `${fmt(model.lowest.n)} full laps`;
      return back > 0 ? `${laps}, then ${back} back to ${COLORS[model.lowest.lowest]}` : laps;
    }
    if (model.sim) return "The string is empty";
    return model.groups ? "Adding up the rows" : "Adding up the distances";
  }

  if (model.sim) {
    const st = simState(scene, t);
    const step = model.sim.steps[st.k];
    if (!step) return "The string is empty";
    const move = `Move ${fmt(st.k + 1)} / ${fmt(model.input.length)}`;
    if (st.lifted) return `${move} · ${COLORS[step.from]} → ${COLORS[step.color]} +${step.distance}`;
    if (st.j < 0) return move;
    const probe = step.probes[st.j]!;
    const asked = `ranking ${probe.ranking}: indexOf('${COLORS[probe.color]}')`;
    return `${move} · ${asked}${st.scan >= 1 ? ` = ${probe.pos}` : ""}`;
  }
  if (model.lowest) {
    if (t >= schedule.scanStart) return "lowest is the smallest color after r";
    const landed = landedBy(schedule.read!, t);
    return `${fmt(landed)} / ${fmt(model.input.length)} colors read · lowest ${lowestAt(model.lowest, landed)}`;
  }
  if (model.alt) {
    const counted = `${fmt(landedBy(schedule.count!, t))} / ${fmt(model.input.length)} moves counted`;
    return t < schedule.scanStart ? counted : "Skipping the empty colors right after r";
  }
  if (!model.groups) {
    const w = model.walk!;
    const landed = landedBy(schedule.walk!, t);
    const sum = landed > 0 ? w.sumAfter[landed - 1]! : 0;
    return `${fmt(landed)} / ${fmt(w.moves.length)} moves · ${walkCodeOf(model.variant).sum} ${fmt(sum)}`;
  }
  if (t < schedule.orderStart) {
    return `${fmt(landedBy(schedule.count!, t))} / ${fmt(model.input.length)} moves counted`;
  }
  if (t < schedule.returnStart) return `Ordering ${model.order!.length} colors`;
  const k = schedule.rows.findLastIndex((times) => t >= times.lapAt);
  if (k < 0) return "Back to red";
  return `Row ${k + 1} / ${model.groups.length} · sum ${fmt(sumAt(model, schedule, t))}`;
}

// --- player chapters and code trace ------------------------------------------

function chapters(model: Day2Model, schedule: Schedule): Chapter[] {
  const total = { label: "Total", start: schedule.sumStart };
  if (model.sim) {
    // One per run of a colour: `r×5`, then each jump and its run.
    const { steps } = model.sim;
    const { blocks, start } = schedule.sim!;
    return [
      ...blocks.map((k, b) => ({
        label: `${COLORS[steps[k]!.color]}×${fmt((blocks[b + 1] ?? steps.length) - k)}`,
        start: b === 0 ? 0 : start[k]!,
      })),
      total,
    ];
  }
  if (model.lowest) return [{ label: "Read", start: 0 }, total];
  if (!schedule.count) return [{ label: "Walk", start: 0 }, total];
  if (model.alt) return [{ label: "Count", start: 0 }, { label: "Skipped colors", start: schedule.scanStart }, total];
  return [
    { label: "Count", start: 0 },
    { label: "Order", start: schedule.orderStart },
    { label: "Sum", start: schedule.returnStart },
    total,
  ];
}

type Vars = Record<string, string | number>;

/** One move of part 1's walk, for a file's variables: move `i` (0-based), once added or still turning. */
interface WalkVarsAt {
  walk: Walk;
  i: number;
  /** Its distance has been added. */
  done: boolean;
}

/** How a part 1 file names its loop: the lines it runs and its variables. */
export interface WalkCode {
  /** Reading the input, before the loop. */
  start: string;
  /** Building what the loop needs, after `start` (Arnau's `cheatmap`). */
  prepare?: string;
  /** Before the first move. */
  init: string;
  /** While the needle turns: the distance being worked out. */
  step: string;
  /** The second half of a full turn, for a file that turns 0 into 6 on its own line. */
  lap?: string;
  /** Once a move has landed. */
  added: string;
  print: string;
  /** What the file calls the sum (the counter and the status use it). */
  sum: string;
  /** The counter's label, top right. */
  counter: string;
  initVars: Vars;
  vars(at: WalkVarsAt): Vars;
}

/** `day-2/day2-1-aleix.ts`. */
const ALEIX_WALK_CODE: WalkCode = {
  start: "const moves",
  init: "let current: number = 0",
  step: "const distance = ((move",
  added: "sum += distance",
  print: "console.log(sum)",
  sum: "sum",
  counter: "SUM",
  initVars: { current: colorVar(0), sum: 0 },
  vars: ({ walk, i, done }) => ({
    move: colorVar(walk.moves[i]!),
    current: colorVar(done ? walk.moves[i]! : walk.from[i]!),
    distance: walk.distance[i]!,
    sum: done ? walk.sumAfter[i]! : walk.sumAfter[i]! - walk.distance[i]!,
  }),
};

/** The reference solution, `day-2/day2-1-reference.ts`: the step and the sum are one line. */
const REFERENCE_WALK_CODE: WalkCode = {
  start: "const program = parseProgram(",
  init: "let position = 0",
  step: "total += stepsBetween(position, colour)",
  added: "position = colour",
  print: "console.log(total)",
  sum: "total",
  counter: "TOTAL",
  initVars: { position: colorVar(0), total: 0 },
  vars: ({ walk, i, done }) => ({
    colour: colorVar(walk.moves[i]!),
    position: colorVar(done ? walk.moves[i]! : walk.from[i]!),
    "stepsBetween(position, colour)": walk.distance[i]!,
    total: done ? walk.sumAfter[i]! : walk.sumAfter[i]! - walk.distance[i]!,
  }),
};

/**
 * `day-2/day2-1-arnau.ts`: an `r` goes in front of the input, so its loop
 * reads pairs from `i = 1` and looks each one up in `cheatmap`, the 6×6 table
 * of distances it built first. Move `k` of the walk is his `i = k + 1`.
 */
const ARNAU_WALK_CODE: WalkCode = {
  start: "const input = ('r' + file).split('')",
  prepare: "cheatmap.set(",
  init: "var res = 0",
  step: "res += cheatmap.get(input[i - 1] + input[i])!",
  added: "for (var i = 1; i < input.length; i++)",
  print: "console.log(res)",
  sum: "res",
  counter: "RES",
  initVars: { "input[0]": "'r'", res: 0 },
  vars: ({ walk, i, done }) => ({
    i: i + 1,
    "input[i - 1] + input[i]": `'${COLORS[walk.from[i]!]}${COLORS[walk.moves[i]!]}'`,
    "cheatmap.get(…)": walk.distance[i]!,
    res: done ? walk.sumAfter[i]! : walk.sumAfter[i]! - walk.distance[i]!,
  }),
};

/** Joel's `day-2/day2-1-joel.java`: a 0 is a full lap on its own line. */
const JOEL_WALK_CODE: WalkCode = {
  start: "String instructions = Files.readString(path).trim()",
  init: "int currentPosIdx = 0",
  step: "int distanceMoved = (nextIdx - currentPosIdx + sizePattern) % sizePattern",
  lap: "if (distanceMoved == 0) { distanceMoved = sizePattern; }",
  added: "totalDistanceRobot += distanceMoved",
  print: 'System.out.println("Total distance traveled: " + totalDistanceRobot)',
  sum: "totalDistanceRobot",
  counter: "TOTAL",
  initVars: { totalDistanceRobot: 0, currentPosIdx: colorVar(0) },
  vars: ({ walk, i, done }) => ({
    i,
    nextChar: `'${COLORS[walk.moves[i]!]}'`,
    nextIdx: colorVar(walk.moves[i]!),
    currentPosIdx: colorVar(done ? walk.moves[i]! : walk.from[i]!),
    distanceMoved: walk.distance[i]!,
    totalDistanceRobot: done ? walk.sumAfter[i]! : walk.sumAfter[i]! - walk.distance[i]!,
  }),
};

/** Part 1's code by variant ("" is Aleix's). */
export const WALK_CODES: Record<string, WalkCode> = {
  "": ALEIX_WALK_CODE,
  arnau: ARNAU_WALK_CODE,
  joel: JOEL_WALK_CODE,
  reference: REFERENCE_WALK_CODE,
};

const walkCodeOf = (variant: string | undefined) => WALK_CODES[variant ?? ""] ?? ALEIX_WALK_CODE;

/** Part 1's loop. */
function walkTrace(walk: Walk, s: Stream, t: number, code: WalkCode): Trace {
  const landed = landedBy(s, t);
  if (landed < walk.moves.length && t >= landAt(s, landed) - s.sweep) {
    // A full lap gets its own line in Joel's, once the modulo has given 0.
    const late = t >= landAt(s, landed) - s.sweep / 2;
    const line = code.lap && late && walk.distance[landed] === AMOUNT ? code.lap : code.step;
    return { line, vars: code.vars({ walk, i: landed, done: false }) };
  }
  if (landed === 0) return { line: code.init, vars: code.initVars };
  return { line: code.added, vars: code.vars({ walk, i: landed - 1, done: true }) };
}

/** The lines of Aleix's part 2, `day-2/day2-2-aleix.ts`, that the trace points at. */
export const ORDER_CODE = {
  start: "const moves",
  first: "frequencies.set(num, 1)",
  again: "frequencies.set(num, current + 1)",
  push: "indexAmount.push",
  probe: "const possible = (currentPos + distance) % size",
  hit: "if (frequencies.has(possible))",
  remove: "frequencies.delete(currentPos)",
  move: "currentPos = nextPos",
  stop: "while (currentPos !== -1)",
  sumInit: "let sum: number = 0",
  laps: "sum += amount * totalColors",
  hasNext: "if (next)",
  jump: "sum += ((next[0] - index",
  print: "console.log(sum)",
};

/** Part 2's summing loop over `indexAmount` in `day-2/day2-2-aleix.ts`. */
function sumTrace(groups: Group[], schedule: Schedule, t: number): Trace {
  const k = schedule.rows.findLastIndex((times) => t >= times.lapAt);
  if (k < 0) return { line: ORDER_CODE.sumInit, vars: { sum: 0 } };
  const group = groups[k]!;
  const times = schedule.rows[k]!;
  const base = { i: k, index: colorVar(group.pos), amount: group.amount };
  if (t < times.jumpAt) {
    const sum = t >= times.lapAt + LAP_SPIN ? group.sumAfterLaps : group.sumBefore;
    return { line: ORDER_CODE.laps, vars: { ...base, sum } };
  }
  if (group.next === -1) return { line: ORDER_CODE.hasNext, vars: { ...base, next: "undefined", sum: group.sumAfter } };
  const sum = t >= times.jumpAt + JUMP_SPIN ? group.sumAfter : group.sumAfterLaps;
  return { line: ORDER_CODE.jump, vars: { ...base, "next[0]": colorVar(group.next), sum } };
}

/** The lines of Arnau's part 2, `day-2/day2-2-arnau.ts`, that the trace points at. */
export const ALT_CODE = {
  start: "const input",
  count: "input.forEach",
  entries: "const arrCount",
  init: "var edgecase = 0",
  empty: "if (arrCount[i][1] == 0)",
  full: "else break",
  print: "console.log((input.length",
};

/** `day-2/day2-2-arnau.ts`. */
function altTrace(model: Day2Model, schedule: Schedule, t: number): Trace {
  const alt = model.alt!;
  if (t >= schedule.sumStart) {
    return {
      line: ALT_CODE.print,
      vars: { "input.length": alt.n, edgecase: alt.edgecase },
    };
  }
  const c = schedule.count!;
  if (t < schedule.scanStart) {
    const spawned = spawnedBy(c, t);
    if (spawned === 0) return { line: ALT_CODE.start };
    const i = spawned - 1;
    const a = model.input[i]!;
    return { line: ALT_CODE.count, vars: { a: COLORS[a]!, "leterCount.get(a)": model.count!.slotOf[i]! + 1 } };
  }
  const j = schedule.scan.findLastIndex((at) => t >= at);
  if (j < 0) {
    if (t < schedule.scanStart + SCAN_LEAD / 2) return { line: ALT_CODE.entries, vars: { "arrCount.length": AMOUNT } };
    return { line: ALT_CODE.init, vars: { edgecase: 0 } };
  }
  const probe = alt.probes[j]!;
  const edgecase = alt.probes.slice(0, j + 1).reduce((e, p) => (p.empty ? p.i : e), 0);
  const vars = { i: probe.i, "arrCount[i]": `[${COLORS[probe.i]}, ${probe.count}]`, edgecase };
  return { line: probe.empty ? ALT_CODE.empty : ALT_CODE.full, vars };
}

/** The lines of the reference's part 2, `day-2/day2-2-reference.ts`. */
export const LOWEST_CODE = {
  start: "const program = parseProgram(",
  init: "let lowest = LAP",
  check: "if (colour !== 0 && colour < lowest) lowest = colour",
  print: "console.log(program.length * LAP - (LAP - lowest))",
};

/**
 * The reference's part 2: `lowest` follows the chips as they land (each one
 * is a turn of its `for`), then the formula is logged.
 */
function lowestTrace(model: Day2Model, schedule: Schedule, t: number): Trace {
  const pass = model.lowest!;
  const s = schedule.read!;
  if (t >= schedule.sumStart) {
    const vars: Vars = { "program.length": pass.n, LAP: AMOUNT, lowest: pass.lowest };
    if (t >= schedule.lowest!.answerAt) vars.answer = model.total;
    return { line: LOWEST_CODE.print, vars };
  }
  if (t < s.start / 2) return { line: LOWEST_CODE.start, vars: { "program.length": pass.n } };
  const landed = landedBy(s, t);
  if (landed === 0) return { line: LOWEST_CODE.init, vars: { lowest: AMOUNT } };
  const colour = model.input[landed - 1]!;
  return { line: LOWEST_CODE.check, vars: { colour: colorVar(colour), lowest: pass.lowestAfter[landed - 1]! } };
}

/** The lines of Joel's part 2, `day-2/day2-2-joel.java`. */
export const SIM_CODE = {
  start: "String instructions = Files.readString(path).trim()",
  init: "int currentPosIdx = 0",
  probe: "int posBestInRanking = instructions.indexOf(charAtMaxDistanceAtRanking(",
  found: "if(posBestInRanking != -1){",
  next: "int nextPos = waypointPatternColors.indexOf(instructions.charAt(posBestInRanking))",
  distance: "int distanceMoved = (nextPos - currentPosIdx + sizePattern) % sizePattern",
  lap: "if (distanceMoved == 0) { distanceMoved = sizePattern; }",
  add: "totalDistanceRobot += distanceMoved",
  move: "currentPosIdx = nextPos",
  delete: "sb.deleteCharAt(posBestInRanking)",
  print: 'System.out.println("Total distance traveled: " + totalDistanceRobot)',
};

/**
 * Joel's part 2, move by move: each probe is the `indexOf` line, then its
 * `if` once it answered; the hit works out `nextPos` and `distanceMoved` while
 * it flies, adds and moves when it lands, and is deleted as the gap closes.
 */
function simTrace(scene: Scene, t: number): Trace {
  const { model, schedule } = scene;
  const sim = model.sim!;
  const times = schedule.sim!;
  if (t >= schedule.sumStart) return { line: SIM_CODE.print, vars: { totalDistanceRobot: model.total } };
  const st = simState(scene, t);
  const step = sim.steps[st.k];
  if (!step) return { line: SIM_CODE.print, vars: { totalDistanceRobot: model.total } };
  const before = step.totalAfter - step.distance;
  if (st.j < 0 && !st.lifted) {
    if (t < (times.start[0] ?? 0) / 2) return { line: SIM_CODE.start, vars: { "instructions.length()": step.length } };
    return { line: SIM_CODE.init, vars: { totalDistanceRobot: 0, currentPosIdx: colorVar(0) } };
  }
  const base = { totalDistanceRobot: before, currentPosIdx: colorVar(step.from) };
  if (!st.lifted) {
    const probe = step.probes[st.j]!;
    const vars: Vars = { ...base, ranking: probe.ranking, "charAtMaxDistanceAtRanking(…)": `'${COLORS[probe.color]}'` };
    if (st.scan < 1) return { line: SIM_CODE.probe, vars };
    return { line: SIM_CODE.found, vars: { ...vars, posBestInRanking: probe.pos } };
  }
  const k = st.k;
  const read = { posBestInRanking: step.pos, nextPos: colorVar(step.color) };
  if (t < times.landAt[k]! - times.sweep) return { line: SIM_CODE.next, vars: { ...base, ...read } };
  if (t < times.landAt[k]!) {
    const late = t >= times.landAt[k]! - times.sweep / 2;
    const line = late && step.distance === AMOUNT ? SIM_CODE.lap : SIM_CODE.distance;
    return { line, vars: { ...base, ...read, distanceMoved: step.distance } };
  }
  const moved = { totalDistanceRobot: step.totalAfter, currentPosIdx: colorVar(step.color), distanceMoved: step.distance };
  if (t < times.closeAt[k]! + times.close * 0.3) return { line: SIM_CODE.add, vars: { ...moved, posBestInRanking: step.pos } };
  if (t < times.closeAt[k]! + times.close * 0.5) return { line: SIM_CODE.move, vars: { ...moved, posBestInRanking: step.pos } };
  return { line: SIM_CODE.delete, vars: { ...moved, posBestInRanking: step.pos, "instructions.length()": step.length - 1 } };
}

/**
 * Which line of the replayed file is running at `t`, matched by its text:
 * `day-2/day2-P-aleix.ts` (or the variant's own file: Arnau's, Joel's Java,
 * the reference).
 */
function trace(scene: Scene, t: number): Trace {
  const { model, schedule } = scene;
  if (model.sim) return simTrace(scene, t);
  if (model.lowest) return lowestTrace(model, schedule, t);
  if (model.alt) return altTrace(model, schedule, t);
  if (model.walk) {
    const code = walkCodeOf(model.variant);
    if (t >= schedule.sumStart) return { line: code.print, vars: { [code.sum]: model.total } };
    const s = schedule.walk!;
    if (t < s.start) return { line: code.prepare && t >= s.start / 2 ? code.prepare : code.start };
    return walkTrace(model.walk, s, t, code);
  }
  if (t >= schedule.sumStart) return { line: ORDER_CODE.print, vars: { sum: model.total } };

  const c = schedule.count!;

  if (t < schedule.orderStart) {
    const spawned = spawnedBy(c, t);
    if (spawned === 0) return { line: ORDER_CODE.start };
    const i = spawned - 1;
    const slot = model.count!.slotOf[i]!;
    const distinct = model.count!.firstOf.filter((f) => f >= 0 && f < spawned).length;
    return {
      line: slot === 0 ? ORDER_CODE.first : ORDER_CODE.again,
      vars: { num: colorVar(model.input[i]!), current: slot === 0 ? "undefined" : slot, "frequencies.size": distinct },
    };
  }

  if (t < schedule.returnStart) {
    const k = schedule.order.findLastIndex((times) => t >= times.pushAt);
    const step = model.order![Math.max(0, k)]!;
    const times = schedule.order[Math.max(0, k)]!;
    const base = { currentPos: colorVar(step.pos) };
    if (t < (times.probeAt[0] ?? times.deleteAt)) {
      return { line: ORDER_CODE.push, vars: { ...base, currentAmountHere: step.amount } };
    }
    if (t < times.deleteAt) {
      const j = times.probeAt.findLastIndex((at) => t >= at);
      const probe = step.probes[j]!;
      return {
        line: probe.found ? ORDER_CODE.hit : ORDER_CODE.probe,
        vars: { ...base, distance: probe.distance, possible: colorVar(probe.possible) },
      };
    }
    const nextPos = step.next === -1 ? -1 : colorVar(step.next);
    if (t < times.moveAt) return { line: ORDER_CODE.remove, vars: { ...base, nextPos } };
    return {
      line: step.next === -1 ? ORDER_CODE.stop : ORDER_CODE.move,
      vars: { currentPos: nextPos },
    };
  }

  return sumTrace(model.groups!, schedule, t);
}

// --- sound -----------------------------------------------------------------------

/** Every chip of `s` pops off the tape, on the left where the tape head is. */
function takeOffCues(cues: SoundCue[], s: Stream) {
  for (let i = 0; i < s.n; i++) {
    cues.push({ at: spawnAt(s, i), sound: "pop", gain: 0.4, pan: -0.6, pitch: scaleStep(i % 3) });
  }
}

function soundCues(model: Day2Model, schedule: Schedule): SoundCue[] {
  const cues: SoundCue[] = [];
  // Every colour has its own note, so the input plays as a melody: r is F#, v is F# an octave up.
  const note = (color: number) => scaleStep(color);
  // Landings sound on the side of the wheel their sector is on.
  const pan = (color: number) => Math.cos(angleOf(color)) * 0.6;

  if (schedule.count) {
    const c = schedule.count;
    takeOffCues(cues, c);
    model.input.forEach((color, i) => {
      cues.push({ at: landAt(c, i), sound: "coin", gain: 0.8, pan: pan(color), pitch: note(color) });
    });
  }

  if (model.alt) {
    // The edge case: missing colours tick, the first one there rings.
    cues.push({ at: schedule.scanStart, sound: "whoosh", duration: 0.5, gain: 0.5 });
    model.alt.probes.forEach((probe, j) => {
      const at = schedule.scan[j]!;
      if (probe.empty) cues.push({ at, sound: "tick", pitch: scaleStep(-2), gain: 0.7, pan: pan(probe.i) });
      else cues.push({ at, sound: "ding", pitch: note(probe.i), gain: 0.7, pan: pan(probe.i) });
    });
  } else if (schedule.count) {

    cues.push({ at: schedule.orderStart - 0.3, sound: "whoosh", duration: 0.5, gain: 0.5 });
    model.order!.forEach((step, k) => {
      const times = schedule.order[k]!;
      cues.push({ at: times.pushAt, sound: "whoosh", duration: PUSH * 0.8, gain: 0.5, pan: pan(step.pos) });
      cues.push({ at: times.pushAt + PUSH, sound: "coin", pitch: scaleStep(3 + k), gain: 0.8 });
      step.probes.forEach((probe, j) => {
        const at = times.probeAt[j]!;
        if (probe.found) cues.push({ at, sound: "ding", pitch: note(probe.possible), gain: 0.7, pan: pan(probe.possible) });
        else cues.push({ at, sound: "tick", pitch: scaleStep(-2), gain: 0.7, pan: pan(probe.possible) });
      });
      cues.push({ at: times.deleteAt, sound: "pop", pitch: scaleStep(-1), gain: 0.35 });
      if (step.next !== -1) cues.push({ at: times.moveAt, sound: "whoosh", duration: MOVE, gain: 0.45 });
      // The last colour: nothing left to probe, the ordering locks in.
      else cues.push({ at: times.deleteAt, sound: "lock", duration: DELETE });
    });
    cues.push({ at: schedule.returnStart, sound: "whoosh", duration: RETURN, gain: 0.6 });
  }

  /** Ticks as the eased needle crosses each sector border between `from` and `from + d`. */
  const sweepTicks = (start: number, spin: number, from: number, d: number) => {
    for (let j = 1; j <= d; j++) {
      const at = start + unease((j - 0.5) / d) * spin;
      const border = from + j - 0.5;
      cues.push({ at, sound: "tick", gain: 0.35, pitch: scaleStep(j - 1), pan: Math.cos(angleOf(border)) * 0.5 });
    }
  };

  if (model.sim) {
    // Joel's: every -1 ticks, the hit pops out of the string, the needle ticks
    // to it and the landing rings like part 1's (a bell for a full lap).
    const times = schedule.sim!;
    model.sim.steps.forEach((step, k) => {
      step.probes.forEach((probe, j) => {
        if (probe.pos !== -1) return;
        const at = times.start[k]! + (j + SCAN_SHARE) * times.probe[k]!;
        cues.push({ at, sound: "tick", pitch: scaleStep(-2), gain: 0.7, pan: pan(probe.color) });
      });
      cues.push({ at: times.liftAt[k]!, sound: "pop", gain: 0.4, pitch: scaleStep(k % 3) });
      const end = times.landAt[k]!;
      sweepTicks(end - times.sweep, times.sweep, step.totalAfter - step.distance, step.distance);
      const color = step.color;
      if (step.distance === AMOUNT) cues.push({ at: end, sound: "ding", gain: 0.55, pan: pan(color), pitch: note(color) });
      else cues.push({ at: end, sound: "coin", gain: 0.85, pan: pan(color), pitch: note(color) });
    });
  } else if (model.lowest) {
    // The reference: every colour read lands with its note, a bell when it lowers `lowest`;
    // then a lap that rings red and the turn back to `lowest`.
    const pass = model.lowest;
    const s = schedule.read!;
    const times = schedule.lowest!;
    takeOffCues(cues, s);
    model.input.forEach((color, i) => {
      const lowered = pass.lowestAfter[i] !== lowestAt(pass, i);
      cues.push({ at: landAt(s, i), sound: lowered ? "ding" : "coin", gain: lowered ? 0.7 : 0.6, pan: pan(color), pitch: note(color) });
    });
    sweepTicks(times.lapAt, LAP_SPIN, 0, AMOUNT);
    cues.push({ at: times.lapEnd, sound: "ding", gain: 0.6, pan: pan(0), pitch: note(0) });
    const back = AMOUNT - pass.lowest;
    if (back > 0) {
      sweepTicks(times.backAt, times.backEnd - times.backAt, pass.lowest, back);
      cues.push({ at: times.backEnd, sound: "coin", gain: 0.85, pan: pan(pass.lowest), pitch: note(pass.lowest) });
    }
  } else if (model.groups) {
    // Per row: a full lap that rings the colour's bell, then the jump to the next colour.
    let steps = 0;
    model.groups.forEach((group, k) => {
      const times = schedule.rows[k]!;
      sweepTicks(times.lapAt, LAP_SPIN, steps, AMOUNT);
      const color = group.pos;
      cues.push({ at: times.lapAt + LAP_SPIN, sound: "ding", gain: 0.6, pan: pan(color), pitch: note(color) });
      if (group.next === -1) return;
      sweepTicks(times.jumpAt, JUMP_SPIN, steps, group.distance);
      steps += group.distance;
      const next = group.next;
      cues.push({ at: times.jumpAt + JUMP_SPIN, sound: "coin", gain: 0.85, pan: pan(next), pitch: note(next) });
    });
  } else if (model.alt) {
    // The sum: a lap for the n − 1 full turns, one sector, then the skipped ones.
    const edgecase = model.alt.edgecase;
    const times = altSumTimes(schedule.sumStart, edgecase);
    sweepTicks(times.lapAt, LAP_SPIN, 0, AMOUNT);
    cues.push({ at: times.lapEnd, sound: "ding", gain: 0.6, pan: pan(0), pitch: note(0) });
    sweepTicks(times.stepAt, times.stepEnd - times.stepAt, AMOUNT, 1);
    cues.push({ at: times.stepEnd, sound: "coin", gain: 0.85, pan: pan(1), pitch: note(1) });
    if (edgecase > 0) {
      const end = (1 + edgecase) % AMOUNT;
      sweepTicks(times.skipAt, times.skipEnd - times.skipAt, AMOUNT + 1, edgecase);
      cues.push({ at: times.skipEnd, sound: "coin", gain: 0.85, pan: pan(end), pitch: note(end) });
    }
  } else if (model.walk) {
    // The walk: the needle ticks once per sector it passes, the landing rings the colour.
    const s = schedule.walk!;
    const w = model.walk!;
    takeOffCues(cues, s);
    w.moves.forEach((color, i) => {
      const d = w.distance[i]!;
      const end = landAt(s, i);
      sweepTicks(end - s.sweep, s.sweep, i > 0 ? w.sumAfter[i - 1]! : 0, d);
      if (d === AMOUNT) cues.push({ at: end, sound: "ding", gain: 0.55, pan: pan(color), pitch: note(color) });
      else cues.push({ at: end, sound: "coin", gain: 0.85, pan: pan(color), pitch: note(color) });
    });
  }

  // The terms fly into the sum while the tension builds.
  cues.push({ at: schedule.sumStart - 0.4, sound: "lock", duration: 0.4 });
  if (termTexts(model).length > 0) cues.push({ at: schedule.sumStart, sound: "riser", duration: schedule.mulEnd - schedule.sumStart, gain: 0.9 });
  termTexts(model).forEach((_, j) => {
    const flyStart = schedule.sumStart + j * TAG_STAGGER + TAG_FADE;
    cues.push({ at: flyStart, sound: "pop", pitch: scaleStep(1 + j), gain: 0.6 });
    cues.push({ at: flyStart + TAG_FLY, sound: "coin", pitch: scaleStep(3 + j), gain: 0.8 });
  });
  cues.push({ at: schedule.mulEnd, sound: "boom" });
  cues.push({ at: schedule.mulEnd, sound: "jackpot", gain: 0.9 });
  return cues;
}

// --- entry point -----------------------------------------------------------------

/** "16 moves", "2,000 moves": how many moves an input holds. */
function countLabel(input: string): string {
  return `${fmt(parseMoves(input).length)} moves`;
}

export default defineVisualization({
  options: [
    {
      id: "version",
      label: "Input",
      choices: [
        { value: "small", label: `Sample · ${countLabel(sample)}` },
        { value: "edge", label: `Sample without o, y · ${countLabel(sampleEdge)}` },
        { value: "full", label: (input) => `${input.name} · ${countLabel(input.text)}`, needsInput: true },
      ],
    },
  ],

  run({ canvas, ctx, width, height, input, part, variant, options, play, status, onResize, onThemeChange }) {
    const version: Version = options.version === "full" || options.version === "edge" ? options.version : "small";
    const moves = parseMoves(version === "full" ? input : version === "edge" ? sampleEdge : sample);
    if (moves.length === 0) {
      status("No moves found in the input");
      return;
    }

    // Part 2's alternatives each have their own drawing (Arnau's formula, the
    // reference's `lowest`, Joel's simulation). Part 1's turn the same needle
    // (Arnau's reads each turn from a 6×6 table): only their code traces differ.
    const model = solve(moves, part, variant);
    if (model.groups?.length === 0) {
      status("No red moves: part 2 has nowhere to start");
      return;
    }

    const pace = PACES[version];
    const schedule = createSchedule(model, pace);
    const chip = version === "full" ? 24 : 30;
    const members: number[][] = Array.from({ length: AMOUNT }, () => []);
    model.walk?.distance.forEach((d, i) => members[d - 1]!.push(i));

    const scene: Scene = {
      ctx,
      theme: readTheme(canvas, ctx),
      model,
      schedule,
      chip,
      maxColor: Math.max(1, ...(model.count?.counts ?? [1])),
      maxDistance: Math.max(1, ...(model.walk?.perDistance ?? [1])),
      members,
      status,
      ...layout(chip, width, height),
    };
    // Positions only depend on the size, so a resize just lays the scene out again.
    onResize((size) => Object.assign(scene, layout(chip, size.width, size.height)));
    // Colours come from the page's CSS variables: read them again in the new theme.
    onThemeChange(() => (scene.theme = readTheme(canvas, ctx)));

    const streams = [schedule.count, schedule.walk, schedule.read].filter((s): s is Stream => s !== undefined);
    const timeline: Timeline = {
      duration: schedule.duration,
      draw: (t) => draw(scene, t),
      autoSpeed(t) {
        const sim = schedule.sim;
        if (sim) {
          // Each run of one colour is its own stream: it starts at 1× (the jump's
          // probes) and brakes before the next jump. A move takes longer than a
          // chip of a stream (it never overlaps the next), so it speeds up sooner.
          const pacing = (1.5 * (pace.spawn * SIM_SCAN + sim.fly + sim.close)) / pace.spawn;
          const k = lastAtOrBefore(sim.start, t);
          if (k < 0 || t > sim.end) return 1;
          const b = lastAtOrBefore(sim.blocks, k);
          const first = sim.blocks[b]!;
          const next = sim.blocks[b + 1];
          const until = next === undefined ? sim.end : sim.start[next]!;
          const moves = k - first + (t - sim.start[k]!) / ((sim.start[k + 1] ?? sim.end) - sim.start[k]!);
          return Math.min(pace.autoSpeed(moves * pacing), brake(until - t));
        }
        const s = streams.find((s) => t >= s.start && t <= s.end);
        if (!s) return 1;
        return Math.min(pace.autoSpeed((t - s.start) / s.spawn), brake(s.end - t));
      },
      chapters: chapters(model, schedule),
      trace: (t) => trace(scene, t),
      cues: soundCues(model, schedule),
    };
    play(timeline);
  },
});
