/**
 * Day 3 as a probe sweeping the grid: the loops visit every `#` in reading
 * order and try it as the corner of a square, one size after another (part 1)
 * or one size and tilt after another (part 2, so the probe spins as it
 * grows). A dashed outline is the candidate being checked; when its other
 * three corners are `#` too, the square locks in. Around it, the bounds of
 * what is being swept: the pivot's row and column (`i`, `j`), the biggest
 * square that fits on the grid (where `size` stops) and, in part 2, the
 * squares at the lowest and highest `rotation` of the current size, with the
 * fan between them.
 *
 * Then the count: an empty total box pops in under the grid, and the squares
 * light up and fly into it one by one, each adding 1 to the total and
 * filling the box a little more.
 *
 * On the sample every candidate is a step of its own and its corners are
 * checked one by one, in `makesSquare`'s order, stopping at the first miss
 * like the `&&` does. On the random input each point's candidates are swept
 * in one go.
 *
 * `day3-1-aleix.ts` and `day3-2-aleix.ts` have no bounds: the probe grows to
 * the row's width (and in part 2 spins from `-size` to `size - 1`) wherever
 * that takes it, off the grid too, where a corner reads `undefined` and fails
 * the `&&`. The other solutions'
 * candidates with a corner off the grid fail on `undefined` straight away, so
 * they take no time (see `model.ts`).
 *
 * Part 1's alternatives are the same sweep: Arnau's (`day3-1-arnau.ts`) and Joel's
 * (`day3-1-joel.ts`) only change the names, and the code panel follows each
 * corner check on its own line. Joel's checks the right corner before the one
 * below and also visits the `#` on the last row and column, which have no
 * size to try.
 *
 * Part 2's alternative (`day3-2-arnau.ts`) is the same sweep with its own loops:
 * `n` for the size and `m` for the tilt, which only turns one way (from 0 up,
 * past `n` when the grid allows), so the fan only opens downwards and squares
 * are found from other corners. Its corners are checked in its own order and
 * the code panel follows its lines.
 *
 * Part 2's second alternative (Joel's `day3-2-joel.java`) works by pairs
 * instead: every `#` in turn is `A`, and the probe sweeps every other `#` as
 * `B` like a radar, a spoke to each. The arrow `AB` turned by 90° leads to `C`
 * and `D`, which are looked up in the set of trees. Every square is found four
 * times, once from each of its sides, and the side it was found from lights
 * up; the box counts up to `count` and ends on `count / 4`.
 *
 * The reference solutions are pairs too, but each `A` only sweeps the `B`
 * that find every square once (the tree below it in part 1; in part 2 the
 * later trees lower down and not to its right, until `D` would leave the
 * grid), so the box ends on `count` itself.
 *
 * Everything is drawn from the timeline position alone, so it can be scrubbed.
 * Drawn like a blueprint, as days 1 and 2.
 *
 * Sounds like a sonar: every point pings, every square found rings a coin
 * that climbs with its size; in the count every square that drops into the
 * box rings a coin a little higher than the last (a continuous glide, not
 * the pentatonic scale), and the answer is a bass drop and a jackpot.
 */
import type { Part } from "../../domain/day";
import { scaleStep, type SoundCue } from "../../domain/sound";
import { defineVisualization, type Chapter, type Timeline, type Trace } from "../../domain/visualization";
import {
  candidateAt,
  checkOrder,
  cornersOf,
  isPoint,
  pairCornersAt,
  parseGrid,
  partnerAt,
  sizeLimit,
  solve,
  tiltRange,
  type Cell,
  type Day3Model,
} from "./model";
import sample from "./sample.txt?raw";

type Version = "small" | "full";

interface Pace {
  /** Seconds (at 1×) per candidate, or for all of a point's candidates with `perPoint`. */
  step: number;
  perPoint: boolean;
  /** Seconds (at 1×) between two points. */
  gap: number;
  /** Auto speed after `k` steps (candidates, or points with `perPoint`). */
  autoSpeed(k: number): number;
  /** Seconds (at 1×) between two squares taking off for the total box. */
  countGap: number;
  /** Seconds (at 1×) a square takes from lighting up to dropping into the box. */
  countFly: number;
  /** Auto speed after `k` squares have taken off. */
  countSpeed(k: number): number;
}

const SMALL_COUNT = { countGap: 0.9, countFly: 1.5, countSpeed: () => 1 };
const FULL_COUNT = { countGap: 0.35, countFly: 1.1, countSpeed: (k: number) => 1 + (k / 8) ** 2 };

const PACES: Record<Version, Record<Part, Pace>> = {
  small: {
    1: { step: 0.55, perPoint: false, gap: 0.35, autoSpeed: (k) => 1 + k / 10, ...SMALL_COUNT },
    2: { step: 0.3, perPoint: false, gap: 0.3, autoSpeed: (k) => 1 + k / 10, ...SMALL_COUNT },
  },
  // Slow for the first ~12 points (and ~8 squares), then keeps accelerating (capped by the player).
  full: {
    1: { step: 0.6, perPoint: true, gap: 0.1, autoSpeed: (k) => 1 + (k / 12) ** 2, ...FULL_COUNT },
    2: { step: 0.6, perPoint: true, gap: 0.1, autoSpeed: (k) => 1 + (k / 12) ** 2, ...FULL_COUNT },
  },
};

/** Real seconds the scan takes to slow down by a factor of e before the answer (256× to 1× in 1 s). */
const BRAKE = 1 / Math.log(256);
const brake = (left: number) => 1 + Math.max(0, left) / BRAKE;

/** The player's speed range (`application/playback.ts`): auto speeds are clamped to it. */
const PLAYER_SPEED = { min: 0.25, max: 256 } as const;
/** Most of the run (real seconds, at auto speed) the count may take; the scan gets the rest. */
const COUNT_SHARE = 0.2;

const PAD = 16;
const HUD_Y = 26;
/** Where the grid starts. */
const MAIN_TOP = 56;
/** Biggest cell, so the sample doesn't turn into a few huge dots. */
const MAX_CELL = 56;
/** Share of a candidate's step at which each of its three corners is checked. */
const CHECK_AT = [0.2, 0.4, 0.6] as const;
/** Share of a candidate's step at which a square locks in. */
const HIT_AT = 0.75;
/** Timeline seconds a square stays lit after it is found. */
const GLOW = 0.6;
const SCAN_START = 0.8;
/** Pause between the end of the scan and the count. */
const REVEAL_LEAD = 0.6;
/** Seconds (at 1×) the total box takes to pop in, before the first square takes off. */
const BOX_IN = 0.6;
/** Share of a square's flight it spends lighting up in place before it moves. */
const LIFT = 0.25;
/** Side, in pixels, a square has shrunk to when it drops into the box. */
const DROP_SIZE = 10;
/** How high (in pixels) a flying square arcs. */
const ARC = 40;
/** Seconds (at 1×) the box bumps after a square drops in. */
const BUMP = 0.3;
const BOX_H = 52;

// --- math helpers ------------------------------------------------------------

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const lerp = (a: number, b: number, p: number) => a + (b - a) * p;
const ease = (p: number) => (p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2);
const progress = (t: number, start: number, end: number) => clamp((t - start) / (end - start), 0, 1);
const fmt = (n: number) => n.toLocaleString("en-US");

/** Index of the last element of `sorted` that is `<= value`, or -1. */
function lastAtOrBefore(sorted: Float64Array, value: number): number {
  let lo = 0;
  let hi = sorted.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (sorted[mid]! <= value) lo = mid + 1;
    else hi = mid;
  }
  return lo - 1;
}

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

interface Schedule {
  /** When each base point's sweep starts. */
  starts: Float64Array;
  /** How long each base point's sweep lasts (0 when it has no candidates). */
  sweeps: Float64Array;
  /** Candidates of the bases before each one, for the auto speed. */
  before: Float64Array;
  /** When each square is found, in order. */
  foundAt: Float64Array;
  scanEnd: number;
  /** The total box pops in. */
  revealStart: number;
  /** The first square takes off; the next ones follow every `countGap`. */
  launch0: number;
  countGap: number;
  countFly: number;
  /** The last square drops into the box: the answer. */
  revealEnd: number;
  duration: number;
}

const launchAt = (s: Schedule, i: number) => s.launch0 + i * s.countGap;
const arriveAt = (s: Schedule, i: number) => launchAt(s, i) + s.countFly;
/** Squares that have taken off for the box by `t`. */
const launchedBy = (s: Schedule, n: number, t: number) => clamp(Math.floor((t - s.launch0) / s.countGap) + 1, 0, n);
/** Squares that have dropped into the box by `t`: the total shown. */
const arrivedBy = (s: Schedule, n: number, t: number) => clamp(Math.floor((t - s.launch0 - s.countFly) / s.countGap) + 1, 0, n);

function createSchedule(model: Day3Model, pace: Pace, detail: boolean): Schedule {
  const n = model.bases.length;
  const starts = new Float64Array(n);
  const sweeps = new Float64Array(n);
  const before = new Float64Array(n);
  let t = SCAN_START;
  let candidates = 0;
  model.bases.forEach((base, k) => {
    starts[k] = t;
    sweeps[k] = base.candidates === 0 ? 0 : pace.perPoint ? pace.step : base.candidates * pace.step;
    before[k] = candidates;
    candidates += base.candidates;
    t += sweeps[k]! + pace.gap;
  });

  // A square locks in once its corners are checked; in a fast sweep, as its candidate starts.
  const hitAt = detail && !pace.perPoint ? HIT_AT : 0;
  const foundAt = new Float64Array(model.squares.length);
  model.squares.forEach((square, s) => {
    const base = model.bases[square.base]!;
    foundAt[s] = starts[square.base]! + (sweeps[square.base]! * (square.candidate + hitAt)) / base.candidates;
  });

  const scanEnd = t;
  const revealStart = scanEnd + REVEAL_LEAD;
  const launch0 = revealStart + BOX_IN;
  const squares = model.squares.length;
  const revealEnd = squares > 0 ? launch0 + (squares - 1) * pace.countGap + pace.countFly : launch0;
  return {
    starts,
    sweeps,
    before,
    foundAt,
    scanEnd,
    revealStart,
    launch0,
    countGap: pace.countGap,
    countFly: pace.countFly,
    revealEnd,
    duration: revealEnd + 2,
  };
}

/** Where the scan is at `t`: the base being tried and how far into its candidates. */
interface ScanState {
  /** Index of the current base, -1 before the first one. */
  k: number;
  /** Candidate being checked, or undefined between two points. */
  candidate?: number;
  /** How far (0 to 1) into the current candidate's step. */
  local: number;
}

function scanAt(model: Day3Model, schedule: Schedule, t: number): ScanState {
  if (t >= schedule.scanEnd) return { k: model.bases.length, local: 0 };
  const k = lastAtOrBefore(schedule.starts, t);
  if (k < 0) return { k, local: 0 };
  const sweep = schedule.sweeps[k]!;
  const base = model.bases[k]!;
  const u = sweep > 0 ? (t - schedule.starts[k]!) / sweep : 1;
  if (u >= 1) return { k, local: 0 };
  const x = u * base.candidates;
  const candidate = Math.floor(x);
  return { k, candidate, local: x - candidate };
}

/** The timeline's auto speed: slow at first, faster and faster, braking before the scan ends and before the answer. */
function autoSpeedOf(model: Day3Model, schedule: Schedule, pace: Pace): (t: number) => number {
  return (t) => {
    if (t >= schedule.launch0 && t <= schedule.revealEnd) {
      const launched = (t - schedule.launch0) / schedule.countGap;
      return Math.min(pace.countSpeed(launched), brake(schedule.revealEnd - t));
    }
    if (t < SCAN_START || t > schedule.scanEnd) return 1;
    const k = Math.max(0, lastAtOrBefore(schedule.starts, t));
    const into = schedule.sweeps[k]! > 0 ? clamp((t - schedule.starts[k]!) / schedule.sweeps[k]!, 0, 1) : 1;
    const steps = pace.perPoint ? k + into : schedule.before[k]! + into * model.bases[k]!.candidates;
    return Math.min(pace.autoSpeed(steps), brake(schedule.scanEnd - t));
  };
}

/** Real seconds the player takes from `from` to `to` at auto speed (sampled like its seek bar). */
function realSeconds(speed: (t: number) => number, from: number, to: number, steps = 20_000): number {
  const step = (to - from) / steps;
  let total = 0;
  for (let i = 0; i < steps; i++) total += step / clamp(speed(from + (i + 0.5) * step), PLAYER_SPEED.min, PLAYER_SPEED.max);
  return total;
}

/** Shortest flight (timeline seconds) a squeezed count gives a square, so it can still be followed. */
const MIN_FLY = 0.5;

/**
 * The pace with the count squeezed into `COUNT_SHARE` of the run: when the
 * count (box popping in to the end) would take longer at auto speed, the
 * squares take off closer together and fly faster (down to `MIN_FLY`). The
 * scan doesn't change.
 */
function fitCount(model: Day3Model, pace: Pace, detail: boolean): { pace: Pace; schedule: Schedule } {
  const schedule = createSchedule(model, pace, detail);
  const scan = realSeconds(autoSpeedOf(model, schedule, pace), 0, schedule.revealStart);
  const budget = (scan * COUNT_SHARE) / (1 - COUNT_SHARE);
  const count = (p: Pace, s: Schedule) => realSeconds(autoSpeedOf(model, s, p), s.revealStart, s.duration);
  if (count(pace, schedule) <= budget) return { pace, schedule };

  // Real time only grows with the gap and the flight: bisect the share of them to keep.
  const scaled = (f: number) => {
    const p = { ...pace, countGap: pace.countGap * f, countFly: Math.max(Math.min(MIN_FLY, pace.countFly), pace.countFly * f) };
    return { pace: p, schedule: createSchedule(model, p, detail) };
  };
  let lo = 1e-3;
  let hi = 1;
  for (let i = 0; i < 24; i++) {
    const mid = Math.sqrt(lo * hi);
    const fit = scaled(mid);
    if (count(fit.pace, fit.schedule) <= budget) lo = mid;
    else hi = mid;
  }
  return scaled(lo);
}

// --- layout --------------------------------------------------------------------

interface Layout {
  width: number;
  height: number;
  /** Top left of the grid and the size of a cell. */
  x0: number;
  y0: number;
  cell: number;
}

function layout(model: Day3Model, width: number, height: number): Layout {
  const { rows, cols } = model.grid;
  const w = width - 2 * PAD;
  // Room below the grid for the total box.
  const h = height - MAIN_TOP - PAD - BOX_H - 12;
  const cell = Math.max(1, Math.min(MAX_CELL, w / cols, h / rows));
  return {
    width,
    height,
    cell,
    x0: PAD + (w - cols * cell) / 2,
    y0: MAIN_TOP + (h - rows * cell) / 2,
  };
}

const cx = (l: Layout, c: Cell) => l.x0 + (c.col + 0.5) * l.cell;
const cy = (l: Layout, c: Cell) => l.y0 + (c.row + 0.5) * l.cell;

// --- theme ---------------------------------------------------------------------

interface Theme {
  surface: string;
  border: string;
  text: string;
  muted: string;
  accent: string;
  inkSoft: string;
  inkTint: string;
  /** Between wash and ink: points the scan hasn't reached yet. */
  inkMid: string;
  gridDot: string;
  font: string;
}

function readTheme(canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D): Theme {
  const styles = getComputedStyle(canvas);
  const v = (name: string, fallback: string) => styles.getPropertyValue(name).trim() || fallback;
  const accent = v("--accent", "#2b45f5");
  const inkTint = v("--ink-tint", "#edf0ff");
  return {
    surface: v("--surface", "#ffffff"),
    border: v("--border", "#ebe9f2"),
    text: v("--text", "#1e1b2e"),
    muted: v("--muted", "#625e75"),
    accent,
    inkSoft: v("--ink-soft", "#c3ccff"),
    inkTint,
    inkMid: mixColor(ctx, inkTint, accent, 0.45),
    gridDot: v("--grid-dot", "#dfe4f7"),
    font: styles.fontFamily || "monospace",
  };
}

// --- scene ---------------------------------------------------------------------

interface Scene extends Layout {
  ctx: CanvasRenderingContext2D;
  theme: Theme;
  model: Day3Model;
  schedule: Schedule;
  /** One step per candidate (the sample): corner checks shown one by one. */
  detail: boolean;
  /** For each point of the grid (row by row): the base index it is, or the next base after it. */
  visitedBy: Int32Array;
  status(text: string): void;
}

// --- drawing -------------------------------------------------------------------

/**
 * A closed outline, added to the current path. It closes with `lineTo` back
 * round to the second corner instead of `closePath`, which gets slower the
 * more shapes the path already holds (thousands of squares in one path took
 * hundreds of milliseconds a frame). Going on to the second corner gives the
 * first one a proper join; in a single path the segment drawn twice doesn't
 * get darker.
 */
function outline(ctx: CanvasRenderingContext2D, l: Layout, corners: readonly Cell[]) {
  ctx.moveTo(cx(l, corners[0]!), cy(l, corners[0]!));
  for (let i = 1; i <= corners.length + 1; i++) {
    const c = corners[i % corners.length]!;
    ctx.lineTo(cx(l, c), cy(l, c));
  }
}

function drawBackdrop(scene: Scene) {
  const { ctx, theme, model, cell, x0, y0 } = scene;
  const { rows, cols } = model.grid;
  ctx.strokeStyle = theme.border;
  ctx.lineWidth = 1;
  ctx.strokeRect(x0 - 0.5, y0 - 0.5, cols * cell + 1, rows * cell + 1);

  // On big cells, a faint dot marks every `.` so the lattice reads.
  if (cell < 10) return;
  ctx.fillStyle = theme.gridDot;
  const r = Math.max(1, cell * 0.06);
  ctx.beginPath();
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const x = x0 + (col + 0.5) * cell;
      const y = y0 + (row + 0.5) * cell;
      ctx.moveTo(x + r, y);
      ctx.arc(x, y, r, 0, Math.PI * 2);
    }
  }
  ctx.fill();
}

/** The pivot's row and column (`i`, `j`), as bands across the grid that cross on it. */
function drawCrosshair(scene: Scene, base: Cell) {
  const { ctx, theme, model, cell, x0, y0 } = scene;
  ctx.fillStyle = theme.inkTint;
  ctx.fillRect(x0, y0 + base.row * cell, model.grid.cols * cell, cell);
  ctx.globalAlpha = 0.6;
  ctx.fillRect(x0 + base.col * cell, y0, cell, model.grid.rows * cell);
  ctx.globalAlpha = 1;
}

/** A small label on a translucent pill, so it reads over points and squares. */
function drawLabel(scene: Scene, text: string, x: number, y: number, align: "left" | "right" | "center", color: string) {
  const { ctx, theme } = scene;
  ctx.font = `10px ${theme.font}`;
  const w = ctx.measureText(text).width + 8;
  // Kept on the canvas: the unbounded probe's corners can be far off it.
  const left = clamp(align === "left" ? x : align === "right" ? x - w : x - w / 2, 2, scene.width - w - 2);
  y = clamp(y, 9, scene.height - 9);
  ctx.globalAlpha = 0.85;
  ctx.fillStyle = theme.surface;
  ctx.beginPath();
  ctx.roundRect(left, y - 7, w, 14, 4);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = color;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(text, left + 4, y + 0.5);
}

/**
 * The ranges the probe sweeps from this pivot: the biggest square it tries
 * (where `size` stops: the edge of the grid, or past it when the loops have
 * no bounds), and in part 2 the squares at the
 * lowest and highest `rotation` of the current size, with the fan between
 * them and the track the `(i + rotation, j + size)` corner runs along.
 */
function drawRanges(scene: Scene, base: Cell, size: number, rotation: number) {
  const { ctx, theme, model, detail } = scene;
  const { size: sizeName, rotation: rotationName } = namesOf(model);
  const px = cx(scene, base);
  const py = cy(scene, base);

  // Max size: the square at rotation 0, the one every size grows towards.
  const max = sizeLimit(model, base);
  const big = cornersOf(base, max, 0);
  ctx.strokeStyle = theme.muted;
  ctx.globalAlpha = 0.75;
  ctx.lineWidth = 1;
  ctx.setLineDash([2, 4]);
  ctx.beginPath();
  outline(ctx, scene, big);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;
  drawLabel(scene, `max ${sizeName} ${max}`, cx(scene, big[2]), cy(scene, big[2]) + 12, "right", theme.muted);

  if (model.part === 1) return;

  // Rotation range of this size.
  const [lo, hi] = tiltRange(model, base, size);
  const top = cornersOf(base, size, lo)[1];
  const bottom = cornersOf(base, size, hi)[1];
  const tx = cx(scene, top);
  const ty0 = cy(scene, top);
  const ty1 = cy(scene, bottom);

  // The fan of directions `v` sweeps through.
  ctx.globalAlpha = 0.35;
  ctx.fillStyle = theme.inkSoft;
  ctx.beginPath();
  ctx.moveTo(px, py);
  ctx.lineTo(tx, ty0);
  ctx.lineTo(tx, ty1);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = 1;

  // The extreme squares.
  ctx.strokeStyle = theme.accent;
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 1;
  ctx.setLineDash([1, 3]);
  ctx.beginPath();
  outline(ctx, scene, cornersOf(base, size, lo));
  if (hi !== lo) outline(ctx, scene, cornersOf(base, size, hi));
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;

  // The track, a tick per rotation, the current one bigger.
  ctx.strokeStyle = theme.accent;
  ctx.lineWidth = detail ? 2 : 1.5;
  ctx.beginPath();
  ctx.moveTo(tx, ty0);
  ctx.lineTo(tx, ty1);
  const tick = detail ? 5 : 3;
  const step = hi > lo ? (ty1 - ty0) / (hi - lo) : 0;
  if (step === 0 || Math.abs(step) >= 4) {
    for (let r = lo; r <= hi; r++) {
      const y = ty0 + (r - lo) * step;
      ctx.moveTo(tx - tick, y);
      ctx.lineTo(tx + tick, y);
    }
  }
  ctx.stroke();
  const cy0 = ty0 + (rotation - lo) * step;
  ctx.fillStyle = theme.accent;
  ctx.beginPath();
  ctx.arc(tx, cy0, detail ? 4 : 2.5, 0, Math.PI * 2);
  ctx.fill();

  drawLabel(scene, `${rotationName} ${lo}`, tx + tick + 4, ty0, "left", theme.accent);
  if (hi !== lo) drawLabel(scene, `${rotationName} ${hi}`, tx + tick + 4, ty1, "left", theme.accent);
}

/**
 * Squares found by `t` that are still on the grid; the ones just found glow.
 * The first `launched` have flown to the total box and leave a faint ghost.
 */
function drawSquares(scene: Scene, t: number, found: number, launched: number) {
  const { ctx, theme, model, schedule, detail, cell } = scene;
  if (found === 0) return;
  const width = detail ? Math.min(3, Math.max(1.5, cell * 0.06)) : 1;

  if (launched > 0) {
    ctx.beginPath();
    for (let s = 0; s < launched; s++) outline(ctx, scene, model.squares[s]!.corners);
    ctx.globalAlpha = detail ? 0.7 : Math.min(0.35, 3 / Math.sqrt(launched));
    ctx.strokeStyle = theme.inkSoft;
    ctx.lineWidth = 1;
    ctx.setLineDash(detail ? [4, 4] : []);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
  }
  if (launched >= found) return;

  // Settled squares in one path: a wash on big cells, then a thin outline.
  ctx.beginPath();
  for (let s = launched; s < found; s++) outline(ctx, scene, model.squares[s]!.corners);
  if (detail) {
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = theme.inkTint;
    ctx.fill();
  }
  // Fainter as they pile up, so thousands of tilted squares still read as a mesh.
  ctx.globalAlpha = detail ? 0.8 : Math.min(0.5, 5 / Math.sqrt(found));
  ctx.strokeStyle = theme.accent;
  ctx.lineWidth = width;
  ctx.stroke();
  ctx.globalAlpha = 1;

  // Squares just found glow on top, one by one (they're the last ones found).
  for (let s = found - 1; s >= launched; s--) {
    const heat = 1 - (t - schedule.foundAt[s]!) / GLOW;
    if (heat <= 0) break;
    ctx.beginPath();
    outline(ctx, scene, model.squares[s]!.corners);
    ctx.globalAlpha = 0.25 * heat;
    ctx.fillStyle = theme.accent;
    ctx.fill();
    ctx.globalAlpha = Math.min(1, 0.4 + heat);
    ctx.lineWidth = width + 1.5 * heat;
    ctx.stroke();
    if (model.pairs) {
      // The side it was found from: AB.
      const [a, b] = model.squares[s]!.corners;
      ctx.beginPath();
      ctx.moveTo(cx(scene, a), cy(scene, a));
      ctx.lineTo(cx(scene, b), cy(scene, b));
      ctx.lineWidth = width + 3 * heat;
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
}

/** Every `#`: ink once the scan has reached it, paler before. */
function drawPoints(scene: Scene, k: number) {
  const { ctx, theme, model, cell, detail, visitedBy } = scene;
  const points = model.grid.points;
  const round = cell >= 6;
  const r = detail ? cell * 0.2 : round ? cell * 0.3 : Math.max(1.2, cell * 0.36);

  for (const visited of [false, true]) {
    ctx.fillStyle = visited ? theme.accent : theme.inkMid;
    ctx.beginPath();
    points.forEach((p, i) => {
      if (visitedBy[i]! <= k !== visited) return;
      const x = cx(scene, p);
      const y = cy(scene, p);
      if (round) {
        ctx.moveTo(x + r, y);
        ctx.arc(x, y, r, 0, Math.PI * 2);
      } else ctx.rect(x - r, y - r, 2 * r, 2 * r);
    });
    ctx.fill();
  }
}

const onGrid = (grid: Day3Model["grid"], c: Cell) => c.row >= 0 && c.row < grid.rows && c.col >= 0 && c.col < grid.cols;

type CheckState = "pending" | "hit" | "miss" | "skipped";

/** What each of `makesSquare`'s three checks shows `local` of the way into a candidate. */
function checkStates(scene: Scene, corners: readonly Cell[], local: number): CheckState[] {
  const { grid } = scene.model;
  const states: CheckState[] = [];
  let missed = false;
  checkOrder(scene.model).forEach((corner, j) => {
    if (missed) return states.push("skipped");
    if (local < CHECK_AT[j]!) return states.push("pending");
    const c = corners[corner]!;
    const hit = isPoint(grid, c.row, c.col);
    if (!hit) missed = true;
    states.push(hit ? "hit" : "miss");
  });
  return states;
}

/** The candidate being checked, and its corners' checks on big cells. */
function drawProbe(scene: Scene, corners: readonly Cell[], local: number) {
  const { ctx, theme, cell, detail, model } = scene;

  ctx.strokeStyle = theme.text;
  ctx.globalAlpha = 0.7;
  ctx.lineWidth = detail ? 1.5 : 1;
  ctx.setLineDash(detail ? [6, 5] : [3, 3]);
  ctx.beginPath();
  outline(ctx, scene, corners);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;

  if (detail) {
    const states = checkStates(scene, corners, local);
    checkOrder(model).forEach((corner, j) => {
      const c = corners[corner]!;
      const x = cx(scene, c);
      const y = cy(scene, c);
      const state = states[j]!;
      if (state === "hit") {
        ctx.strokeStyle = theme.accent;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(x, y, cell * 0.36, 0, Math.PI * 2);
        ctx.stroke();
      } else if (state === "miss") {
        // Off the grid: the row or the cell is `undefined` (Joel's set just doesn't have it).
        const off = model.pairs && model.variant === "joel" ? "not in set" : "undefined";
        if (!onGrid(model.grid, c)) drawLabel(scene, off, x, y - cell * 0.36, "center", theme.muted);
        const d = cell * 0.16;
        ctx.strokeStyle = theme.muted;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x - d, y - d);
        ctx.lineTo(x + d, y + d);
        ctx.moveTo(x + d, y - d);
        ctx.lineTo(x - d, y + d);
        ctx.stroke();
      } else {
        // Not checked yet, or never (the `&&` stopped earlier): a faint ring.
        ctx.strokeStyle = theme.inkSoft;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(x, y, cell * 0.12, 0, Math.PI * 2);
        ctx.stroke();
      }
    });
  }
}

/** An arrow from `a` to `b`, its head `head` pixels long. */
function arrow(ctx: CanvasRenderingContext2D, ax: number, ay: number, bx: number, by: number, head: number) {
  const angle = Math.atan2(by - ay, bx - ax);
  ctx.moveTo(ax, ay);
  ctx.lineTo(bx, by);
  ctx.moveTo(bx - head * Math.cos(angle - 0.45), by - head * Math.sin(angle - 0.45));
  ctx.lineTo(bx, by);
  ctx.lineTo(bx - head * Math.cos(angle + 0.45), by - head * Math.sin(angle + 0.45));
}

/**
 * The second alternative's sweep from `A`: a spoke to every `B` it tries (the
 * ones already tried darker), the arrow `AB` and the same arrow turned by 90°
 * from `B`, which leads to `C`.
 */
function drawPairGuides(scene: Scene, k: number, candidate: number, corners: readonly Cell[]) {
  const { ctx, theme, model, detail, cell } = scene;
  const points = model.grid.points;
  const a = model.bases[k]!;
  const ax = cx(scene, a);
  const ay = cy(scene, a);

  // Every other tree is a B (`if (i == j) continue;`): no zone to shade.

  // Spokes: tried, then still to try.
  for (const done of [true, false]) {
    ctx.beginPath();
    for (let index = done ? 0 : candidate + 1; index < (done ? candidate : a.candidates); index++) {
      const b = points[partnerAt(model, k, index)!]!;
      ctx.moveTo(ax, ay);
      ctx.lineTo(cx(scene, b), cy(scene, b));
    }
    ctx.strokeStyle = theme.inkSoft;
    ctx.globalAlpha = done ? (detail ? 0.6 : 0.3) : detail ? 0.3 : 0.12;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  const [, b, c] = corners as [Cell, Cell, Cell, Cell];
  const bx = cx(scene, b);
  const by = cy(scene, b);
  const head = detail ? 9 : 5;
  const dr = b.row - a.row;
  const dc = b.col - a.col;

  // AB, solid, and AB turned by 90° from B: BC, dashed.
  ctx.strokeStyle = theme.accent;
  ctx.lineWidth = detail ? 2.5 : 1.5;
  ctx.beginPath();
  arrow(ctx, ax, ay, bx, by, head);
  ctx.stroke();
  ctx.setLineDash([4, 3]);
  ctx.lineWidth = detail ? 1.5 : 1;
  ctx.beginPath();
  arrow(ctx, bx, by, cx(scene, c), cy(scene, c), head);
  ctx.stroke();
  ctx.setLineDash([]);

  // B is a `#`: a ring, like a corner that's already checked.
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(bx, by, detail ? cell * 0.36 : Math.max(4, cell * 1.2), 0, Math.PI * 2);
  ctx.stroke();

  drawLabel(scene, `AB (${dr}, ${dc})`, (ax + bx) / 2, (ay + by) / 2, "center", theme.accent);
  drawLabel(scene, `BC (${-dc}, ${dr})`, (bx + cx(scene, c)) / 2, (by + cy(scene, c)) / 2, "center", theme.muted);
}

/** The pivot: a ring and its `i`, `j` (or `A`'s cell, for the second alternative). */
function drawBase(scene: Scene, base: Cell) {
  const { ctx, theme, cell, detail, model } = scene;
  const x = cx(scene, base);
  const y = cy(scene, base);
  const r = detail ? cell * 0.38 : Math.max(5, cell * 1.6);
  ctx.strokeStyle = theme.accent;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();
  const names = namesOf(model);
  const label = model.pairs ? `A (${base.row}, ${base.col})` : `${names.row} ${base.row} · ${names.col} ${base.col}`;
  drawLabel(scene, label, x - r - 4, y - r - 4, "right", theme.accent);
}

/** Which point the scan is on, top left. (The count lives in the total box.) */
function drawHud(scene: Scene, k: number) {
  const { ctx, theme, model } = scene;
  const n = model.bases.length;
  ctx.textBaseline = "middle";
  ctx.font = `11px ${theme.font}`;
  ctx.fillStyle = theme.muted;
  ctx.textAlign = "left";
  ctx.fillText(`${model.pairs ? "A" : "POINT"} ${fmt(clamp(k + 1, 0, n))} / ${fmt(n)}`, PAD, HUD_Y);
}

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The total box, centred over the bottom of the grid, wide enough for the final total. */
function totalBox(scene: Scene): Rect {
  const { ctx, theme, model, width, height } = scene;
  ctx.font = `700 22px ${theme.font}`;
  const w = Math.max(...totalTexts(model).map((text) => ctx.measureText(text).width)) + 56;
  return { x: (width - w) / 2, y: height - PAD - BOX_H + 4, w, h: BOX_H };
}

/**
 * What the total box can say. Joel's pairs count every square four times
 * (`count`), then answer `count / 4`.
 */
function totalTexts(model: Day3Model): string[] {
  const name = namesOf(model).total;
  if (!model.pairs || model.perSquare === 1) return [`${name} = ${fmt(model.total)}`];
  return [`${name} = ${fmt(model.squares.length)}`, `${name} / ${model.perSquare} = ${fmt(model.total)}`];
}

/**
 * The box squares drop into. It pops in empty, fills up from the bottom as
 * they arrive, bumps on every one and shows how many it holds.
 */
function drawTotalBox(scene: Scene, t: number, arrived: number) {
  const { ctx, theme, model, schedule } = scene;
  const appear = progress(t, schedule.revealStart, schedule.revealStart + BOX_IN * 0.8);
  if (appear <= 0) return;

  const last = arrived > 0 ? arriveAt(schedule, arrived - 1) : -Infinity;
  const bump = clamp(1 - (t - last) / BUMP, 0, 1);
  const done = t >= schedule.revealEnd;
  const box = totalBox(scene);
  const scale = (0.85 + 0.15 * ease(appear)) * (1 + 0.07 * bump);
  const cx = box.x + box.w / 2;
  const cy = box.y + box.h / 2;

  ctx.save();
  ctx.globalAlpha = appear;
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  ctx.translate(-cx, -cy);

  ctx.beginPath();
  ctx.roundRect(box.x, box.y, box.w, box.h, 10);
  ctx.fillStyle = theme.surface;
  ctx.fill();

  // Fill level: how much of the answer has arrived.
  const level = model.squares.length > 0 ? arrived / model.squares.length : 0;
  if (level > 0) {
    ctx.save();
    ctx.clip();
    ctx.fillStyle = theme.inkTint;
    ctx.fillRect(box.x, box.y + box.h * (1 - level), box.w, box.h * level);
    ctx.fillStyle = theme.inkSoft;
    ctx.fillRect(box.x, box.y + box.h * (1 - level), box.w, Math.min(2, box.h * level));
    ctx.restore();
  }

  ctx.strokeStyle = done || bump > 0 ? theme.accent : theme.border;
  ctx.lineWidth = done ? 2 : 1 + bump;
  ctx.stroke();

  ctx.fillStyle = theme.accent;
  ctx.font = `700 22px ${theme.font}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  // Named after the solution's variable: the second alternative's is `count`,
  // which ends divided by 4.
  const name = namesOf(model).total;
  ctx.fillText(model.perSquare > 1 && done ? `${name} / ${model.perSquare} = ${fmt(model.total)}` : `${name} = ${fmt(arrived)}`, cx, cy + 1);
  ctx.restore();
}

/**
 * Squares on their way to the box: each lights up in place, then shrinks
 * along an arc into the middle of the box and fades as it drops in.
 */
function drawFlights(scene: Scene, t: number, arrived: number, launched: number) {
  const { ctx, theme, model, schedule } = scene;
  if (launched <= arrived) return;
  const box = totalBox(scene);
  const bx = box.x + box.w / 2;
  const by = box.y + box.h / 2;

  for (let s = arrived; s < launched; s++) {
    const corners = model.squares[s]!.corners;
    const xs = corners.map((c) => cx(scene, c));
    const ys = corners.map((c) => cy(scene, c));
    const mx = (xs[0]! + xs[2]!) / 2;
    const my = (ys[0]! + ys[2]!) / 2;
    const side = Math.hypot(xs[1]! - xs[0]!, ys[1]! - ys[0]!);

    const p = progress(t, launchAt(schedule, s), arriveAt(schedule, s));
    const light = progress(p, 0, LIFT);
    const m = ease(progress(p, LIFT, 1));
    // Geometric shrink, so it keeps a steady pace on screen.
    const scale = (Math.min(1, DROP_SIZE / side) ** m) * (1 + 0.08 * Math.sin(Math.PI * light));
    const x = lerp(mx, bx, m);
    const y = lerp(my, by, m) - Math.sin(Math.PI * m) * ARC;
    const alpha = 1 - progress(m, 0.85, 1);

    ctx.beginPath();
    corners.forEach((_, i) => {
      const px = x + (xs[i]! - mx) * scale;
      const py = y + (ys[i]! - my) * scale;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.closePath();
    ctx.globalAlpha = alpha * (0.15 + 0.25 * light);
    ctx.fillStyle = theme.accent;
    ctx.fill();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = 1.5 + light;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
}

function draw(scene: Scene, t: number) {
  const { ctx, width, height, model, schedule } = scene;
  const scan = scanAt(model, schedule, t);
  const found = lastAtOrBefore(schedule.foundAt, t) + 1;
  const base = scan.k >= 0 && scan.k < model.bases.length ? model.bases[scan.k] : undefined;

  const n = model.squares.length;
  const launched = launchedBy(schedule, n, t);
  const arrived = arrivedBy(schedule, n, t);

  ctx.clearRect(0, 0, width, height);
  drawHud(scene, scan.k);
  drawBackdrop(scene);
  if (base) drawCrosshair(scene, base);
  drawSquares(scene, t, found, launched);
  drawPoints(scene, scan.k);
  if (base && scan.candidate !== undefined) {
    if (model.pairs) {
      const corners = pairCornersAt(model, scan.k, scan.candidate)!;
      drawPairGuides(scene, scan.k, scan.candidate, corners);
      drawProbe(scene, corners, scan.local);
    } else {
      const c = candidateAt(model, base, scan.candidate)!;
      drawRanges(scene, base, c.size, c.rotation);
      drawProbe(scene, cornersOf(base, c.size, c.rotation), scan.local);
    }
  }
  if (base) drawBase(scene, base);
  drawTotalBox(scene, t, arrived);
  drawFlights(scene, t, arrived, launched);

  scene.status(statusAt(model, schedule, t, scan, found, arrived));
}

function statusAt(model: Day3Model, schedule: Schedule, t: number, scan: ScanState, found: number, arrived: number): string {
  const squares = model.pairs ? `count ${fmt(found)}` : `${fmt(found)} square${found === 1 ? "" : "s"}`;
  const point = `${model.pairs ? "A" : "Point"} ${fmt(Math.max(1, scan.k + 1))} / ${fmt(model.bases.length)}`;
  if (t < schedule.scanEnd) return `${point} · ${squares}`;
  if (t < schedule.revealEnd) return `Counting ${fmt(arrived)} / ${fmt(model.squares.length)}`;
  if (model.perSquare > 1) {
    return `Answer: ${fmt(model.squares.length)} / ${model.perSquare} = ${fmt(model.total)} (each square is found ${model.perSquare} times)`;
  }
  return `Answer: ${fmt(model.total)}`;
}

// --- player chapters and code trace ------------------------------------------

function chapters(schedule: Schedule): Chapter[] {
  return [
    { label: "Scan", start: 0 },
    { label: "Count", start: schedule.revealStart },
  ];
}

/** The lines of Aleix's `day3-1-aleix.ts` and `day3-2-aleix.ts` the trace points at, by part. */
export const MAIN_CODE = {
  1: {
    start: "let total = 0",
    point: "if (!isPoint(table, i, j)) continue;",
    check: "if (makesSquare(table, i, j, size))",
    found: "total++",
    end: "console.log(total)",
  },
  2: {
    start: "let total = 0",
    point: "if (!isPoint(table, i, j)) continue;",
    check: "if (makesSquare(table, i, j, size, rotation))",
    found: "total++",
    end: "console.log(total)",
  },
} as const;

/**
 * Which line of `day-3/day3-1-aleix.ts` (or `day3-2-aleix.ts`) is running at `t`, matched by
 * its text: the corner checks while a candidate is on screen, `total++` right
 * after a square is found.
 */
function trace(scene: Scene, t: number): Trace {
  const { model, schedule, detail } = scene;
  if (model.pairs) return pairsTrace(scene, t);
  const inline = INLINE_CODE[`${model.part}:${model.variant}`];
  if (inline) return inlineTrace(scene, t, inline);
  const code = MAIN_CODE[model.part];
  const found = lastAtOrBefore(schedule.foundAt, t) + 1;
  if (t >= schedule.scanEnd) return { line: code.end, vars: { total: found } };

  const scan = scanAt(model, schedule, t);
  if (scan.k < 0) return { line: code.start, vars: { total: 0 } };
  const base = model.bases[scan.k]!;
  const at = { i: base.row, j: base.col };
  if (scan.candidate === undefined) return { line: code.point, vars: { ...at, total: found } };

  const { size, rotation } = candidateAt(model, base, scan.candidate)!;
  const vars: Record<string, number> = model.part === 1 ? { ...at, size, total: found } : { ...at, size, rotation, total: found };
  // `total++`: on the sample for the rest of the step that found a square, in a sweep for a blink.
  const last = found > 0 ? model.squares[found - 1]! : undefined;
  const justFound = last?.base === scan.k && (detail ? last.candidate === scan.candidate : t - schedule.foundAt[found - 1]! < 0.1);
  if (justFound) return { line: code.found, vars };
  return { line: code.check, vars };
}

/**
 * A solution whose corner checks sit on a line each (its `&&` split over
 * lines): the text of the lines the trace points at.
 */
interface InlineCode {
  start: string;
  /** The `#` test on the base corner. */
  point: string;
  found: string;
  end: string;
  /** The corner checks, in the file's `&&` order (the model's `checkOrder`). */
  checks: readonly [string, string, string];
}

/** By `part:variant`. */
export const INLINE_CODE: Record<string, InlineCode> = {
  // Arnau's `day3-1-arnau.ts`.
  "1:arnau": {
    start: "var res = 0",
    point: "if (trees[i][j] == '#')",
    found: "res++",
    end: "console.log(res)",
    checks: ["trees[i + n][j] ==", "trees[i][j + n] ==", "trees[i + n][j + n] =="],
  },
  // Joel's `day3-1-joel.java`.
  "1:joel": {
    start: "int count = 0",
    point: "if (grid[r][c] == '#')",
    found: "count++",
    end: "return count",
    checks: ["grid[r][c + k] ==", "grid[r + k][c] ==", "grid[r + k][c + k] =="],
  },
  // Arnau's `day3-2-arnau.ts`.
  "2:arnau": {
    start: "var res = 0",
    point: "if (trees[i][j] == '#')",
    found: "res++",
    end: "console.log(res)",
    checks: ["trees[i + n][j - m]", "trees[i + m][j + n]", "trees[i + n + m][j + n - m]"],
  },
};

/** What a solution calls the base corner's row and column, the size, the tilt and the counter. */
interface Names {
  row: string;
  col: string;
  size: string;
  rotation: string;
  total: string;
}

function namesOf(model: Day3Model): Names {
  // Arnau's, both parts.
  if (model.variant === "arnau") return { row: "i", col: "j", size: "n", rotation: "m", total: "res" };
  // Joel's: part 1 has no tilt, part 2 (pairs) only uses `count`.
  if (model.variant === "joel") return { row: "r", col: "c", size: "k", rotation: "rotation", total: "count" };
  // The reference: pairs, like Joel's part 2.
  if (model.variant === "reference") return { row: "row", col: "col", size: "side", rotation: "dr", total: "count" };
  return { row: "i", col: "j", size: "size", rotation: "rotation", total: "total" };
}

/**
 * The solutions in `INLINE_CODE`: on the sample the line of the corner being
 * checked, in a sweep the first check; the counter's `++` right after a
 * square is found.
 */
function inlineTrace(scene: Scene, t: number, code: InlineCode): Trace {
  const { model, schedule, detail } = scene;
  const names = namesOf(model);
  const found = lastAtOrBefore(schedule.foundAt, t) + 1;
  if (t >= schedule.scanEnd) return { line: code.end, vars: { [names.total]: found } };

  const scan = scanAt(model, schedule, t);
  if (scan.k < 0) return { line: code.start, vars: { [names.total]: 0 } };
  const base = model.bases[scan.k]!;
  const at = { [names.row]: base.row, [names.col]: base.col };
  if (scan.candidate === undefined) return { line: code.point, vars: { ...at, [names.total]: found } };

  const { size, rotation } = candidateAt(model, base, scan.candidate)!;
  const tilt = model.part === 2 ? { [names.rotation]: rotation } : {};
  const vars = { ...at, [names.size]: size, ...tilt, [names.total]: found };
  const last = found > 0 ? model.squares[found - 1]! : undefined;
  const justFound = last?.base === scan.k && (detail ? last.candidate === scan.candidate : t - schedule.foundAt[found - 1]! < 0.1);
  if (justFound) return { line: code.found, vars };
  if (!detail) return { line: code.checks[0], vars };
  // The last check done so far (the first one before any is done).
  const states = checkStates(scene, cornersOf(base, size, rotation), scan.local);
  const done = states.filter((s) => s === "hit" || s === "miss").length;
  return { line: code.checks[Math.max(0, done - 1)]!, vars };
}

/**
 * `day-3/day3-2-joel.ts`: the pair being checked, `count++` right after a
 * square is found, the result at the end.
 */
function pairsTrace(scene: Scene, t: number): Trace {
  const { model, schedule, detail } = scene;
  const code = PAIRS_CODE[`${model.part}:${model.variant}`]!;
  const found = lastAtOrBefore(schedule.foundAt, t) + 1;
  if (t >= schedule.scanEnd) {
    const vars = model.perSquare > 1 ? { count: found, [`count / ${model.perSquare}`]: model.total } : { count: found };
    return { line: code.end, vars };
  }

  const scan = scanAt(model, schedule, t);
  if (scan.k < 0) return { line: code.start, vars: { count: 0 } };
  if (scan.candidate === undefined) return { line: code.point, vars: { i: scan.k, count: found } };

  const j = partnerAt(model, scan.k, scan.candidate)!;
  const a = model.bases[scan.k]!;
  const b = model.grid.points[j]!;
  const vars = { i: scan.k, j, dr: b.row - a.row, dc: b.col - a.col, count: found };
  const last = found > 0 ? model.squares[found - 1]! : undefined;
  const justFound = last?.base === scan.k && (detail ? last.candidate === scan.candidate : t - schedule.foundAt[found - 1]! < 0.1);
  if (justFound) return { line: code.found, vars };
  return { line: code.check, vars };
}

/** The lines of a pairs solution the trace points at. */
interface PairsCode {
  start: string;
  /** Picking `A`. */
  point: string;
  /** Looking up `C` and `D`. */
  check: string;
  found: string;
  end: string;
}

/** By `part:variant`. */
export const PAIRS_CODE: Record<string, PairsCode> = {
  // Joel's `day3-2-joel.java`.
  "2:joel": {
    start: "int count = 0",
    point: "Point A = trees.get(i)",
    check: "if (treeSet.contains(C) && treeSet.contains(D))",
    found: "count++",
    end: "return count / 4",
  },
  // The reference, `day3-1-reference.ts`.
  "1:reference": {
    start: "let count = 0",
    point: "const a = column[i]",
    check: "if (forest.isTree(b.row, b.col + side)",
    found: "count++",
    end: "console.log(count)",
  },
  // The reference, `day3-2-reference.ts`.
  "2:reference": {
    start: "let count = 0",
    point: "const a = trees[i]",
    check: "if (isTree(b.row - dc, b.col + dr)",
    found: "count++",
    end: "console.log(count)",
  },
};

// --- sound -----------------------------------------------------------------------

/** Highest degree of F# major pentatonic a coin reaches, so big squares never get shrill. */
const TOP_DEGREE = 8;
/** The count's coins glide from this pitch (semitones from F#5)... */
const COUNT_FROM = -7;
/** ...up to this many semitones higher at most... */
const COUNT_RANGE = 24;
/** ...climbing at most this much per square. */
const COUNT_STEP = 2;

function soundCues(model: Day3Model, schedule: Schedule, pace: Pace): SoundCue[] {
  const cues: SoundCue[] = [];
  const { cols } = model.grid;
  const pan = (col: number) => (cols > 1 ? (col / (cols - 1)) * 1.2 - 0.6 : 0);

  // Every point pings as the probe lands on it; on the sample, every candidate ticks.
  model.bases.forEach((base, k) => {
    const start = schedule.starts[k]!;
    cues.push({ at: start, sound: "pop", gain: 0.35, pan: pan(base.col), pitch: scaleStep(k % 3) });
    if (pace.perPoint) return;
    for (let c = 1; c < base.candidates; c++) {
      cues.push({ at: start + c * pace.step, sound: "tick", gain: 0.3, pan: pan(base.col), pitch: scaleStep(-1) });
    }
  });

  // The bigger the square, the higher its coin. (The alternative's `n` isn't
  // the side: a square tilted past 45° has a small `n` and a big `m`. The
  // second one's `size` and `rotation` are `AB`'s `dc` and `dr`.)
  model.squares.forEach((square, s) => {
    const base = model.bases[square.base]!;
    const side = model.alt || model.pairs ? Math.round(Math.hypot(square.size, square.rotation)) : square.size;
    cues.push({
      at: schedule.foundAt[s]!,
      sound: "coin",
      gain: 0.85,
      pan: pan(base.col),
      pitch: scaleStep(Math.min(side - 1, TOP_DEGREE)),
    });
  });

  // Each square lifts off with a pop and drops into the box with a coin, every
  // one a little higher than the last: a continuous glide, off the pentatonic
  // scale on purpose, that climbs as the box fills (at most two semitones a step).
  const step = Math.min(COUNT_STEP, COUNT_RANGE / Math.max(1, model.squares.length - 1));
  model.squares.forEach((_, s) => {
    const pitch = COUNT_FROM + s * step;
    cues.push({ at: launchAt(schedule, s), sound: "pop", gain: 0.3, pitch });
    cues.push({ at: arriveAt(schedule, s), sound: "coin", gain: 0.8, pitch });
  });
  cues.push({ at: schedule.revealEnd, sound: "boom" });
  cues.push({ at: schedule.revealEnd, sound: "jackpot", gain: 0.9 });
  return cues;
}

// --- entry point -----------------------------------------------------------------

/** "10 × 10 · 19 points": the grid's size and how many `#` it has. */
function gridLabel(input: string): string {
  const grid = parseGrid(input);
  return `${grid.cols} × ${grid.rows} · ${fmt(grid.points.length)} points`;
}

export default defineVisualization({
  options: [
    {
      id: "version",
      label: "Input",
      choices: [
        { value: "small", label: `Sample · ${gridLabel(sample)}` },
        { value: "full", label: (input) => `${input.name} · ${gridLabel(input.text)}`, needsInput: true },
      ],
    },
  ],

  run({ canvas, ctx, width, height, input, part, variant, options, play, status, onResize, onThemeChange }) {
    const version: Version = options.version === "full" ? "full" : "small";
    const grid = parseGrid(version === "small" ? sample : input);
    const model = solve(grid, part, variant);
    if (model.bases.length === 0) {
      status("No # to try as a corner");
      return;
    }

    const sized = layout(model, width, height);
    // One step per candidate: its corners can be checked one by one.
    const detail = !PACES[version][part].perPoint;
    const { pace, schedule } = fitCount(model, PACES[version][part], detail);
    const autoSpeed = autoSpeedOf(model, schedule, pace);

    // When the scan reaches each point. With pairs every point is a base, in
    // the solution's own order (column by column for the reference's part 1).
    // Otherwise points come row by row, like the bases: each is reached by
    // the first base at or after it.
    const visitedBy = new Int32Array(grid.points.length);
    if (model.pairs) {
      const baseAt = new Map(model.bases.map((base, k) => [base.row * grid.cols + base.col, k]));
      grid.points.forEach((p, i) => (visitedBy[i] = baseAt.get(p.row * grid.cols + p.col)!));
    } else {
      let k = 0;
      grid.points.forEach((p, i) => {
        while (k < model.bases.length && (model.bases[k]!.row < p.row || (model.bases[k]!.row === p.row && model.bases[k]!.col < p.col))) k++;
        visitedBy[i] = k;
      });
    }

    const scene: Scene = {
      ctx,
      theme: readTheme(canvas, ctx),
      model,
      schedule,
      detail,
      visitedBy,
      status,
      ...sized,
    };
    // Positions only depend on the size, so a resize just lays the scene out again.
    onResize((size) => Object.assign(scene, layout(model, size.width, size.height)));
    // Colours come from the page's CSS variables: read them again in the new theme.
    onThemeChange(() => (scene.theme = readTheme(canvas, ctx)));

    const timeline: Timeline = {
      duration: schedule.duration,
      draw: (t) => draw(scene, t),
      autoSpeed,
      chapters: chapters(schedule),
      trace: (t) => trace(scene, t),
      cues: soundCues(model, schedule, pace),
    };
    play(timeline);
  },
});
