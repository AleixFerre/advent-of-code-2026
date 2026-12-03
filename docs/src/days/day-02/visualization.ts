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
 * Everything is drawn from the timeline position alone, so it can be scrubbed.
 * Drawn like a blueprint, as day 1, with the colours of the wheel on top.
 *
 * Sounds like a music box: every chip pops off the tape, the needle ticks once
 * per sector it passes and the landing rings the colour's own note (a bell
 * when it turned a full lap); the sum is a riser, a bass drop and a jackpot.
 */
import { scaleStep, type SoundCue } from "../../domain/sound";
import { defineVisualization, type Chapter, type Timeline, type Trace } from "../../domain/visualization";
import { AMOUNT, COLORS, parseMoves, solve, type Alt, type Day2Model, type Group, type OrderStep, type Walk } from "./model";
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

interface Schedule {
  /** Part 2: counting the input into the wheel. */
  count?: Stream;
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
 * its alternative: there one number under the table adds up as the needle
 * goes (see `drawSum`).
 */
function termTexts(model: Day2Model): string[] {
  if (model.alt || model.groups) return [];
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

  if (model.alt) {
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
  // Part 2 only lights up its sum, already added up; the alternative adds its terms first.
  const mulEnd = model.alt
    ? altSumTimes(sumStart, model.alt.edgecase).answerAt + ANSWER_POP
    : model.groups
      ? sumStart + ANSWER_POP
      : sumStart + Math.max(0, terms - 1) * TAG_STAGGER + TAG_FADE + TAG_FLY;
  const resultEnd = mulEnd + 0.8;
  return {
    count,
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
  /** Arcs the needle just swept, in steps. */
  trails: { from: number; to: number; alpha: number }[];
  hub: { text: string; color: string; alpha: number };
  /** Opacity of the needle (hidden while it has nothing to do). */
  needle?: number;
  /** Part 2: the colour `findNextOptimum` is looking at. */
  probe?: { color: number; found: boolean; alpha: number };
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
    const end = angleOf(trail.to) - gap;
    if (trail.alpha <= 0 || end <= angleOf(trail.from)) continue;
    ctx.globalAlpha = alpha * trail.alpha * 0.6;
    ctx.beginPath();
    ctx.arc(cx, cy, trailR, angleOf(trail.from), end);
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
    mark(color, found);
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

/**
 * The answer as one number under the table, counting up as it is added to:
 * part 2's `sum`, row by row, or the alternative's formula, term by term.
 * What was just added floats off beside it; at the end it lights up as the
 * answer (`console.log`).
 */
function drawSum(scene: Scene, t: number) {
  const { ctx, theme, hist, model, schedule } = scene;
  const alt = model.alt !== undefined;
  const shownFrom = alt ? schedule.sumStart : schedule.returnStart;
  const shown = progress(t, shownFrom, shownFrom + 0.4);
  const changes = alt ? altChanges(scene) : rowChanges(scene);
  if (changes.length === 0 || shown <= 0) return;

  const j = changes.findLastIndex((change) => t >= change.at);
  const now = changes[j];
  const next = changes[j + 1];
  const before = j > 0 ? changes[j - 1]!.value : 0;
  const value = now ? Math.round(lerp(before, now.value, ease(progress(t, now.at, now.at + SUM_TICK)))) : 0;
  const answer = ease(progress(t, schedule.mulEnd - ANSWER_POP, schedule.mulEnd));

  // Under the table's last row, centred on the table.
  const rows = alt ? AMOUNT + 1 : schedule.rows.length;
  const g = tableGeometry(hist, alt ? AMOUNT + 1 : AMOUNT);
  const size = clamp(g.rowH * 0.7, 18, 28);
  const cx = g.x + g.w / 2;
  const cy = g.top + rows * g.rowH + size;
  ctx.globalAlpha = shown;
  ctx.textBaseline = "middle";

  // "sum = answer" is centred as a whole; the label stays put while the
  // number counts up to its right.
  // The alternative logs its formula straight away: there is no variable to name.
  const label = alt ? "answer =" : "sum =";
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
 * `edgecase` is shown as "skipped": how many empty colours come right after red.
 */
const probeText = (alt: Alt, j: number) => {
  const probe = alt.probes[j]!;
  const color = COLORS[probe.i]!;
  return probe.empty ? `${color} empty → skipped: ${probe.i}` : `${color} is there → stop`;
};

/** The footer of the alternative's table, where its third card starts. */
const skippedText = (skipped: number) => `skipped = ${skipped}`;

/** What each term of the alternative's sum stands for, written beside it as it is added. */
const ALT_TERM_LABELS = ["full laps", "first step", "skipped"];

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
    model.variant === "reference"
      ? "The code kept it as lowest while reading the program: the smallest color after r in it."
      : "The empty colors before it are skipped: the code calls how many it skips edgecase.",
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
  ctx.fillText(model.variant === "reference" ? "colors after r (lowest)" : "colors after r (edgecase)", cols.jump, g.head);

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
  ctx.fillText(skippedText(edgecase), cols.jump, y);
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

// --- frame ---------------------------------------------------------------------------

function draw(scene: Scene, t: number) {
  const { ctx, width, height, model, schedule } = scene;
  ctx.clearRect(0, 0, width, height);
  const picked = progress(t, schedule.sumStart - 0.4, schedule.sumStart + 0.2);

  if (model.alt) {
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
    drawCounter(scene, `SUM ${fmt(landed > 0 ? model.walk!.sumAfter[landed - 1]! : 0)}`);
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
    return model.groups ? "Adding up the rows" : "Adding up the distances";
  }

  if (model.alt) {
    const counted = `${fmt(landedBy(schedule.count!, t))} / ${fmt(model.input.length)} moves counted`;
    return t < schedule.scanStart ? counted : "Skipping the empty colors right after r";
  }
  if (!model.groups) {
    const w = model.walk!;
    const landed = landedBy(schedule.walk!, t);
    const sum = landed > 0 ? w.sumAfter[landed - 1]! : 0;
    return `${fmt(landed)} / ${fmt(w.moves.length)} moves · sum ${fmt(sum)}`;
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
  if (!schedule.count) return [{ label: "Walk", start: 0 }, total];
  if (model.alt) return [{ label: "Count", start: 0 }, { label: "Skipped colors", start: schedule.scanStart }, total];
  return [
    { label: "Count", start: 0 },
    { label: "Order", start: schedule.orderStart },
    { label: "Sum", start: schedule.returnStart },
    total,
  ];
}

/** How a part 1 file names its loop: the lines it runs and its variables. */
interface WalkCode {
  start: string;
  init: string;
  step: string;
  added: string;
  print: string;
  move: string;
  current: string;
  distance: string;
  sum: string;
}

/** `day-2/day2-1-aleix.ts`. */
const WALK_CODE: WalkCode = {
  start: "const moves",
  init: "let current: number = 0",
  step: "const distance = ((move",
  added: "sum += distance",
  print: "console.log(sum)",
  move: "move",
  current: "current",
  distance: "distance",
  sum: "sum",
};

/** The reference solution, `day-2/day2-1-reference.ts`: the step and the sum are one line. */
const REFERENCE_WALK_CODE: WalkCode = {
  start: "const program = parseProgram(",
  init: "let position = 0",
  step: "total += stepsBetween(position, colour)",
  added: "position = colour",
  print: "console.log(total)",
  move: "colour",
  current: "position",
  distance: "stepsBetween(position, colour)",
  sum: "total",
};

/** Part 1's loop. */
function walkTrace(walk: Walk, s: Stream, t: number, code: WalkCode): Trace {
  const landed = landedBy(s, t);
  if (landed < walk.moves.length && t >= landAt(s, landed) - s.sweep) {
    return {
      line: code.step,
      vars: {
        [code.move]: colorVar(walk.moves[landed]!),
        [code.current]: colorVar(walk.from[landed]!),
        [code.distance]: walk.distance[landed]!,
        [code.sum]: landed > 0 ? walk.sumAfter[landed - 1]! : 0,
      },
    };
  }
  if (landed === 0) return { line: code.init, vars: { [code.current]: colorVar(0), [code.sum]: 0 } };
  const i = landed - 1;
  return {
    line: code.added,
    vars: {
      [code.move]: colorVar(walk.moves[i]!),
      [code.current]: colorVar(walk.moves[i]!),
      [code.distance]: walk.distance[i]!,
      [code.sum]: walk.sumAfter[i]!,
    },
  };
}

/** Part 2's summing loop over `indexAmount` in `day-2/day2-2-aleix.ts`. */
function sumTrace(groups: Group[], schedule: Schedule, t: number): Trace {
  const k = schedule.rows.findLastIndex((times) => t >= times.lapAt);
  if (k < 0) return { line: "let sum: number = 0", vars: { sum: 0 } };
  const group = groups[k]!;
  const times = schedule.rows[k]!;
  const base = { i: k, index: colorVar(group.pos), amount: group.amount };
  if (t < times.jumpAt) {
    const sum = t >= times.lapAt + LAP_SPIN ? group.sumAfterLaps : group.sumBefore;
    return { line: "sum += amount * totalColors", vars: { ...base, sum } };
  }
  if (group.next === -1) return { line: "if (next)", vars: { ...base, next: "undefined", sum: group.sumAfter } };
  const sum = t >= times.jumpAt + JUMP_SPIN ? group.sumAfter : group.sumAfterLaps;
  return { line: "sum += ((next[0] - index", vars: { ...base, "next[0]": colorVar(group.next), sum } };
}

/** `day-2/day2-2-arnau.ts`. */
function altTrace(model: Day2Model, schedule: Schedule, t: number): Trace {
  const alt = model.alt!;
  if (t >= schedule.sumStart) {
    return {
      line: "console.log((input.length",
      vars: { "input.length": alt.n, edgecase: alt.edgecase },
    };
  }
  const c = schedule.count!;
  if (t < schedule.scanStart) {
    const spawned = spawnedBy(c, t);
    if (spawned === 0) return { line: "const input" };
    const i = spawned - 1;
    const a = model.input[i]!;
    return { line: "input.forEach", vars: { a: COLORS[a]!, "leterCount.get(a)": model.count!.slotOf[i]! + 1 } };
  }
  const j = schedule.scan.findLastIndex((at) => t >= at);
  if (j < 0) {
    if (t < schedule.scanStart + SCAN_LEAD / 2) return { line: "const arrCount", vars: { "arrCount.length": AMOUNT } };
    return { line: "var edgecase = 0", vars: { edgecase: 0 } };
  }
  const probe = alt.probes[j]!;
  const edgecase = alt.probes.slice(0, j + 1).reduce((e, p) => (p.empty ? p.i : e), 0);
  const vars = { i: probe.i, "arrCount[i]": `[${COLORS[probe.i]}, ${probe.count}]`, edgecase };
  return { line: probe.empty ? "if (arrCount[i][1] == 0)" : "else break", vars };
}

/** The lowest colour after red among the first `n` moves; a full lap if none is. */
function lowestOf(moves: number[], n: number): number {
  let lowest: number = AMOUNT;
  for (let i = 0; i < n; i++) {
    const colour = moves[i]!;
    if (colour !== 0 && colour < lowest) lowest = colour;
  }
  return lowest;
}

/**
 * The reference solution, `day-2/day2-2-reference.ts`: the same formula as
 * Arnau's, written as `n × 6 − (6 − lowest)` with `lowest = 1 + edgecase`.
 * It finds `lowest` while it reads the program, so the trace follows the
 * count and stays on the answer while the colours after red are looked at.
 */
function referenceAltTrace(model: Day2Model, schedule: Schedule, t: number): Trace {
  const alt = model.alt!;
  const c = schedule.count!;
  if (t < schedule.scanStart) {
    const spawned = spawnedBy(c, t);
    if (spawned === 0) return { line: "const program = parseProgram(" };
    const colour = model.input[spawned - 1]!;
    return {
      line: "if (colour !== 0 && colour < lowest) lowest = colour",
      vars: { colour: colorVar(colour), lowest: lowestOf(model.input, spawned) },
    };
  }
  const vars: Record<string, number> = { "program.length": alt.n, lowest: 1 + alt.edgecase };
  if (t >= schedule.sumStart) vars.answer = model.total;
  return { line: "console.log(program.length", vars };
}

/**
 * Which line of `day-2/day2-1-aleix.ts` (or `day2-2-aleix.ts`, `day2-2-arnau.ts`, the reference
 * `day2-1-reference.ts` and `day2-2-reference.ts`) is running at `t`, matched by its text.
 */
function trace(model: Day2Model, schedule: Schedule, t: number): Trace {
  const reference = model.variant === "reference";
  if (model.alt) return reference ? referenceAltTrace(model, schedule, t) : altTrace(model, schedule, t);
  const walkCode = reference ? REFERENCE_WALK_CODE : WALK_CODE;
  if (t >= schedule.sumStart) {
    return model.walk ? { line: walkCode.print, vars: { [walkCode.sum]: model.total } } : { line: "console.log(sum)", vars: { sum: model.total } };
  }

  const c = schedule.count;
  if (!c) {
    const s = schedule.walk!;
    if (t < s.start) return { line: walkCode.start };
    return walkTrace(model.walk!, s, t, walkCode);
  }

  if (t < schedule.orderStart) {
    const spawned = spawnedBy(c, t);
    if (spawned === 0) return { line: "const moves" };
    const i = spawned - 1;
    const slot = model.count!.slotOf[i]!;
    const distinct = model.count!.firstOf.filter((f) => f >= 0 && f < spawned).length;
    return {
      line: slot === 0 ? "frequencies.set(num, 1)" : "frequencies.set(num, current + 1)",
      vars: { num: colorVar(model.input[i]!), current: slot === 0 ? "undefined" : slot, "frequencies.size": distinct },
    };
  }

  if (t < schedule.returnStart) {
    const k = schedule.order.findLastIndex((times) => t >= times.pushAt);
    const step = model.order![Math.max(0, k)]!;
    const times = schedule.order[Math.max(0, k)]!;
    const base = { currentPos: colorVar(step.pos) };
    if (t < (times.probeAt[0] ?? times.deleteAt)) {
      return { line: "indexAmount.push", vars: { ...base, currentAmountHere: step.amount } };
    }
    if (t < times.deleteAt) {
      const j = times.probeAt.findLastIndex((at) => t >= at);
      const probe = step.probes[j]!;
      return {
        line: probe.found ? "if (frequencies.has(possible))" : "const possible = (currentPos + distance) % size",
        vars: { ...base, distance: probe.distance, possible: colorVar(probe.possible) },
      };
    }
    const nextPos = step.next === -1 ? -1 : colorVar(step.next);
    if (t < times.moveAt) return { line: "frequencies.delete(currentPos)", vars: { ...base, nextPos } };
    return {
      line: step.next === -1 ? "while (currentPos !== -1)" : "currentPos = nextPos",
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

  if (model.groups) {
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

    // Only part 2's closed formulas (`day2-2-arnau.ts`, `day2-2-reference.ts`) are
    // drawn differently: part 1's alternatives turn the same needle (Arnau's
    // reads each turn from a 6×6 table), only the reference's code trace has its own lines.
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

    const streams = [schedule.count, schedule.walk].filter((s): s is Stream => s !== undefined);
    const timeline: Timeline = {
      duration: schedule.duration,
      draw: (t) => draw(scene, t),
      autoSpeed(t) {
        const s = streams.find((s) => t >= s.start && t <= s.end);
        if (!s) return 1;
        return Math.min(pace.autoSpeed((t - s.start) / s.spawn), brake(s.end - t));
      },
      chapters: chapters(model, schedule),
      trace: (t) => trace(model, schedule, t),
      cues: soundCues(model, schedule),
    };
    play(timeline);
  },
});
