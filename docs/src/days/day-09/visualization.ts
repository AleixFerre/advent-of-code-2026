/**
 * Day 9, replayed as each file runs it.
 *
 * The board is drawn as read: obstructions hatched, the traces that survived
 * in ink, each damaged tile a dot. A damaged tile turns into its shape, in
 * the accent, at the moment the file settles it, and the four sides it looked
 * at are marked while it decides: a stub for a side that links, a bar for one
 * that blocks, a ring for one still unknown. The panel holds what the code
 * holds, and the work it has done so far.
 *
 * - Arnau's `mainboard.forEach` calls `setCandidate(i)` on every tile in
 *   reading order (the `i` cursor). A call on a tile that isn't 0 returns at
 *   once (a grey ×, `undefined` for a `pos+width` past the last row, drawn on
 *   a ghost row under the board). A damaged one gets `conns` from
 *   `blocksAndConnects`, `isCandidate`, `candidateBinarization` and its
 *   `Object.values(Connections).includes(bits)` scan; once settled it recurses
 *   into every `findNeighbours` tile, known or not, depth first: the call
 *   stack is the thread on the board and the list in the panel. The work
 *   counters show what each look costs: calls that return at once, and the
 *   arrays built on every look and every settle.
 * - The reference first pushes every UNKNOWN tile on `pending` (the rings),
 *   then pops from the top, so it starts at the bottom-right corner and works
 *   backwards: a pop of a tile already settled `continue`s, a settled tile
 *   pushes only its UNKNOWN neighbours. The panel shows the top of `pending`.
 *
 * Then both add the print times in reading order (Arnau's `reduce`, the
 * reference's `totalPrintTime`). On a sample every call or pop gets its own
 * beat, its checks shown one by one; on a random input they are swept and the
 * auto speed takes over. Drawn from the timeline position alone. Blueprint
 * style.
 *
 * Sounds: a tick per call or pop that does nothing, a pop per look, a coin
 * per tile settled (higher for a dearer shape), a riser over the sum, and a
 * bass drop and a jackpot on the answer.
 */
import { scaleStep, type SoundCue } from "../../domain/sound";
import { defineVisualization, type Chapter, type Trace } from "../../domain/visualization";
import {
  arnauStack,
  BASE_TIME,
  CHAR_OF,
  CONNECTION_VALUES,
  DOWN,
  initialSides,
  LEFT,
  OBSTRUCTION,
  RIGHT,
  sidesOfArnau,
  solve,
  UP,
  type Add,
  type ArnauCall,
  type ArnauModel,
  type Day9Model,
  type ReferenceModel,
  type ReferencePop,
} from "./model";
import sample1 from "./sample.txt?raw";
import sample2 from "./sample-2.txt?raw";
import sample3 from "./sample-3.txt?raw";

const PAD = 16;
const HUD_Y = 20;
const TOP = 40;

const INTRO = 0.6;
const OUTRO = 3.2;
/** Real seconds the run takes to slow down by a factor of e before the sum and the answer. */
const BRAKE = 1 / Math.log(256);
/** Share of the run the sum takes. */
const SUM_SHARE = 0.2;

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const ease = (p: number) => (p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2);
const fmt = (n: number) => n.toLocaleString("en-US");

// --- the code lines the trace points at ---------------------------------------------

/** The lines of each file the trace highlights, each found exactly once in it. By `part:variant`. */
export const CODE = {
  "1:arnau": {
    read: "const file = String(await Bun.file(path).text()).trim();",
    parse: "const mainboard = [...input].map(a => Connections[a as keyof typeof Connections]);",
    forEach: "mainboard.forEach((_,i)=>{setCandidate(i)});",
    recurse: "setCandidate(neigbour);",
    check: "if(mainboard[pos]!==0)return;",
    around: "return [N,E,S,W];",
    conns: "const conns = blocksAndConnects(pos);",
    isCandidate: "return (c===2||b===2)",
    notCandidate: "if(!isCandidate(conns))return;",
    limit: "const limitTypeBlocked = conns.reduce(",
    includes: "if(Object.values(Connections).includes(bits as Connection)){",
    set: "mainboard[pos] = candidateBinarization(conns);",
    neighbours: "findNeighbours(pos).forEach(neigbour=>{",
    reduce: "const printTime = mainboard.reduce((add,n,i)=>add+printTimeValue(n,i),0)",
    zero: "if (!(n in Values)) return 0;",
    value: "return (1 + x + y * 1000) * Values[n as keyof typeof Values];",
    log: "console.log(printTime);",
  },
  "1:reference": {
    read: "const board = parseBoard(input);",
    parse: "tiles[(row + 1) * stride + col + 1] = TILE_OF_CHAR[input.charCodeAt(row * (cols + 1) + col)];",
    init: "if (tiles[index] === UNKNOWN) pending[size++] = index;",
    pop: "const index = pending[--size];",
    stale: "if (tiles[index] !== UNKNOWN) continue;",
    deduce: "const shape = deduceShape(tiles, index, stride);",
    around: "const up = tiles[index - stride], right = tiles[index + 1]",
    masks: "const blocked = known & ~linked;",
    linked: "if (bitCount(linked) === 2) return linked;",
    blocked: "if (bitCount(blocked) === 2) return ALL_SIDES & ~blocked;",
    unknown: "return UNKNOWN;",
    skip: "if (shape === UNKNOWN) continue;",
    set: "tiles[index] = shape;",
    push: "if (tiles[index + offset] === UNKNOWN) pending[size++] = index + offset;",
    sum: "total += PRINT_TIME[tiles[(row + 1) * stride + col + 1]] * (1 + row + 1000 * col);",
    log: "console.log(solve(input));",
  },
} as const;

// --- phases of a call or a pop ------------------------------------------------------------------

type ArnauPhase = "call" | "check" | "around" | "conns" | "isCandidate" | "return" | "limit" | "includes" | "set" | "neighbours";
type RefPhase = "pop" | "stale" | "check" | "around" | "masks" | "rule" | "skip" | "set" | "push";

/** Where each phase ends, as a share of the beat. */
const ARNAU_PHASES = {
  returned: [
    ["call", 0.3],
    ["check", 1],
  ],
  look: [
    ["call", 0.1],
    ["check", 0.2],
    ["around", 0.6],
    ["conns", 0.7],
    ["isCandidate", 0.85],
    ["return", 1],
  ],
  settle: [
    ["call", 0.07],
    ["check", 0.14],
    ["around", 0.42],
    ["conns", 0.48],
    ["isCandidate", 0.56],
    ["limit", 0.66],
    ["includes", 0.78],
    ["set", 0.86],
    ["neighbours", 1],
  ],
} as const satisfies Record<string, readonly (readonly [ArnauPhase, number])[]>;

const REF_PHASES = {
  stale: [
    ["pop", 0.4],
    ["stale", 1],
  ],
  look: [
    ["pop", 0.12],
    ["check", 0.2],
    ["around", 0.55],
    ["masks", 0.7],
    ["rule", 0.85],
    ["skip", 1],
  ],
  settle: [
    ["pop", 0.08],
    ["check", 0.14],
    ["around", 0.4],
    ["masks", 0.5],
    ["rule", 0.6],
    ["set", 0.72],
    ["push", 1],
  ],
} as const satisfies Record<string, readonly (readonly [RefPhase, number])[]>;

const arnauKind = (c: ArnauCall) => (c.value !== 0 ? "returned" : c.bits === undefined ? "look" : "settle");
const refKind = (p: ReferencePop) => (p.stale ? "stale" : p.pushed === undefined ? "look" : "settle");

function phaseIn<P extends string>(phases: readonly (readonly [P, number])[], frac: number): { name: P; local: number } {
  let from = 0;
  for (const [name, to] of phases) {
    if (frac < to || to === 1) return { name, local: clamp((frac - from) / (to - from), 0, 1) };
    from = to;
  }
  return { name: phases.at(-1)![0], local: 1 };
}

/** Whether `phase` has started at `now` (never, for a phase this kind of beat doesn't have). */
function reached<P extends string>(phases: readonly (readonly [P, number])[], now: P, phase: P): boolean {
  const order = phases.map(([name]) => name);
  const at = order.indexOf(phase);
  return at >= 0 && order.indexOf(now) >= at;
}

// --- the schedule -----------------------------------------------------------------------

type Kind = "intro" | "parse" | "call" | "init" | "pop" | "sum" | "answer";

interface Beat {
  kind: Kind;
  start: number;
  dur: number;
  detail: boolean;
  /** The call or the pop. */
  i: number;
  speed: number;
  chapter?: string;
}

interface Schedule {
  beats: Beat[];
  starts: Float64Array;
  sumAt: number;
  answerAt: number;
  duration: number;
}

class Builder {
  beats: Beat[] = [];
  t = 0;
  /** Real seconds so far at auto speed (brakes left out). */
  real = 0;
  add(kind: Kind, dur: number, speed: number, opts: { detail?: boolean; i?: number; chapter?: string } = {}) {
    this.beats.push({ kind, start: this.t, dur, detail: opts.detail ?? true, i: opts.i ?? -1, speed, chapter: opts.chapter });
    this.t += dur;
    this.real += dur / speed;
  }
}

function schedule(m: Day9Model, detail: boolean): Schedule {
  const b = new Builder();
  b.add("intro", INTRO, 1, { chapter: "Read" });
  b.add("parse", 2.2, 1);
  const events = m.kind === "arnau" ? m.calls.length : m.pops.length;
  // Swept beats: short, and faster the more there are, so a big board still plays in about half a minute.
  const sweepDur = 0.35;
  const sweepCap = clamp((events * sweepDur) / 25, 24, 256);
  const detailCap = clamp(events / 12, 5, 14);
  const speedAt = (k: number) => (detail ? Math.min(detailCap, 1 + (k / 12) ** 2) : Math.min(sweepCap, 2 + (k / 8) ** 2));
  if (m.kind === "arnau") {
    m.calls.forEach((c, k) => {
      const kind = arnauKind(c);
      const dur = detail ? (kind === "returned" ? 0.8 : kind === "look" ? 1.8 : 2.8) : sweepDur;
      b.add("call", dur, speedAt(k), { i: k, detail, chapter: k === 0 ? "setCandidate" : undefined });
    });
  } else {
    b.add("init", detail ? 3 : 2, 1, { chapter: "Push", detail });
    m.pops.forEach((p, k) => {
      const kind = refKind(p);
      const dur = detail ? (kind === "stale" ? 0.8 : kind === "look" ? 1.8 : 2.6) : sweepDur;
      b.add("pop", dur, speedAt(k), { i: k, detail, chapter: k === 0 ? "Pop" : undefined });
    });
  }
  const sumAt = b.t;
  // The sum gets about a fifth of the run.
  const sumReal = clamp((b.real * SUM_SHARE) / (1 - SUM_SHARE), 2.5, Math.min(8, 2 + (m.board.rows * m.board.cols) / 30));
  const sumDur = detail ? sumReal : sumReal * 2;
  b.add("sum", sumDur, sumDur / sumReal, { chapter: m.kind === "arnau" ? "reduce" : "total" });
  const answerAt = b.t;
  b.add("answer", OUTRO, 1, { chapter: "Answer" });
  return { beats: b.beats, starts: Float64Array.from(b.beats.map((x) => x.start)), sumAt, answerAt, duration: b.t };
}

function beatAt(s: Schedule, t: number): { beat: Beat; frac: number; k: number } {
  let lo = 0;
  let hi = s.starts.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (s.starts[mid]! <= t) lo = mid + 1;
    else hi = mid;
  }
  const k = Math.max(0, lo - 1);
  const beat = s.beats[k]!;
  return { beat, frac: clamp((t - beat.start) / beat.dur, 0, 1), k };
}

function autoSpeedOf(s: Schedule): (t: number) => number {
  return (t) => {
    if (t >= s.answerAt) return 1;
    const { beat } = beatAt(s, t);
    const brakeTo = t < s.sumAt ? s.sumAt : s.answerAt;
    return clamp(Math.min(beat.speed, 1 + Math.max(0, brakeTo - t) / BRAKE), 0.25, 256);
  };
}

// --- theme and scene -------------------------------------------------------------------------

interface Theme {
  surface: string;
  border: string;
  text: string;
  muted: string;
  accent: string;
  inkSoft: string;
  inkTint: string;
  gridDot: string;
  font: string;
}

function readTheme(canvas: HTMLCanvasElement): Theme {
  const styles = getComputedStyle(canvas);
  const v = (name: string, fallback: string) => styles.getPropertyValue(name).trim() || fallback;
  return {
    surface: v("--surface", "#ffffff"),
    border: v("--border", "#ebe9f2"),
    text: v("--text", "#1e1b2e"),
    muted: v("--muted", "#625e75"),
    accent: v("--accent", "#2b45f5"),
    inkSoft: v("--ink-soft", "#c3ccff"),
    inkTint: v("--ink-tint", "#edf0ff"),
    gridDot: v("--grid-dot", "#dfe4f7"),
    font: styles.fontFamily || "monospace",
  };
}

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface Frame {
  plane: Rect;
  side: Rect;
  narrow: boolean;
}

function frameOf(width: number, height: number): Frame {
  if (width < 640) {
    const sideH = 210;
    return {
      narrow: true,
      plane: { x: PAD, y: TOP, w: width - 2 * PAD, h: height - TOP - sideH - 2 * PAD },
      side: { x: PAD, y: height - PAD - sideH, w: width - 2 * PAD, h: sideH },
    };
  }
  const sideW = clamp(width * 0.36, 250, 360);
  return {
    narrow: false,
    plane: { x: PAD, y: TOP, w: width - sideW - 3 * PAD, h: height - TOP - PAD },
    side: { x: width - PAD - sideW, y: TOP, w: sideW, h: height - TOP - PAD },
  };
}

/** Running counts after each call or pop, so the panel can show them at any instant. */
interface Tallies {
  /** Arnau: calls that returned at `mainboard[pos]!==0`, those past the end, looks, settles. Reference: pushes, stale pops, looks, settles. */
  a: Int32Array;
  b: Int32Array;
  c: Int32Array;
  d: Int32Array;
  /** Reference: the most entries `pending` has held so far. */
  e: Int32Array;
}

interface Scene extends Frame {
  ctx: CanvasRenderingContext2D;
  theme: Theme;
  width: number;
  height: number;
  model: Day9Model;
  schedule: Schedule;
  /** Each tile's sides as read (0: no trace). */
  read: number[];
  tallies: Tallies;
  status(text: string): void;
}

function tallies(m: Day9Model): Tallies {
  const n = m.kind === "arnau" ? m.calls.length : m.pops.length;
  const t: Tallies = { a: new Int32Array(n), b: new Int32Array(n), c: new Int32Array(n), d: new Int32Array(n), e: new Int32Array(n) };
  let a = 0;
  let b = 0;
  let c = 0;
  let d = 0;
  if (m.kind === "arnau") {
    m.calls.forEach((call, k) => {
      if (call.value !== 0) a++;
      if (call.value === undefined) b++;
      if (call.value === 0) c++;
      if (call.bits !== undefined) d++;
      t.a[k] = a;
      t.b[k] = b;
      t.c[k] = c;
      t.d[k] = d;
    });
  } else {
    a = m.initial.length;
    let most = a;
    m.pops.forEach((pop, k) => {
      a += pop.pushed?.length ?? 0;
      most = Math.max(most, pop.size + (pop.pushed?.length ?? 0));
      t.e[k] = most;
      if (pop.stale) b++;
      else c++;
      if (pop.pushed) d++;
      t.a[k] = a;
      t.b[k] = b;
      t.c[k] = c;
      t.d[k] = d;
    });
  }
  return t;
}

// --- drawing helpers -------------------------------------------------------------------------------

function drawLabel(scene: Scene, text: string, x: number, y: number, align: "left" | "right" | "center", color: string, size = 10) {
  const { ctx, theme } = scene;
  ctx.font = `${size}px ${theme.font}`;
  const w = ctx.measureText(text).width + 8;
  const h = size + 5;
  const left = clamp(align === "left" ? x : align === "right" ? x - w : x - w / 2, 2, scene.width - w - 2);
  y = clamp(y, h / 2 + 2, scene.height - h / 2 - 2);
  const alpha = ctx.globalAlpha;
  ctx.globalAlpha = alpha * 0.88;
  ctx.fillStyle = theme.surface;
  ctx.beginPath();
  ctx.roundRect(left, y - h / 2, w, h, 4);
  ctx.fill();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(text, left + 4, y + 0.5);
}

class Rows {
  y: number;
  constructor(
    private scene: Scene,
    private bottom: number,
    private x = scene.side.x + 12,
  ) {
    this.y = scene.side.y + 18;
  }
  get room() {
    return this.y <= this.bottom;
  }
  line(text: string, color = this.scene.theme.text, size = 11, bold = false) {
    const { ctx, theme, side } = this.scene;
    if (this.y > this.bottom) return;
    ctx.font = `${bold ? "700 " : ""}${size}px ${theme.font}`;
    ctx.fillStyle = color;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    let shown = text;
    const max = side.w - 24;
    while (shown.length > 4 && ctx.measureText(shown).width > max) shown = shown.slice(0, -2);
    if (shown !== text) shown = `${shown.slice(0, -1)}…`;
    ctx.fillText(shown, this.x, this.y);
    this.y += size + 6;
  }
  gap(h = 6) {
    this.y += h;
  }
}

function drawPanelBox(scene: Scene) {
  const { ctx, theme, side } = scene;
  ctx.fillStyle = theme.surface;
  ctx.strokeStyle = theme.border;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(side.x, side.y, side.w, side.h, 8);
  ctx.fill();
  ctx.stroke();
}

/** The work counters, pinned to the panel's foot; returns where they start. */
function drawCounters(scene: Scene, title: string, rows: [string, string, boolean?][]): number {
  const { ctx, theme, side } = scene;
  const lh = 16;
  const top = side.y + side.h - 12 - rows.length * lh - 18;
  ctx.strokeStyle = theme.border;
  ctx.beginPath();
  ctx.moveTo(side.x + 10, top - 6);
  ctx.lineTo(side.x + side.w - 10, top - 6);
  ctx.stroke();
  ctx.font = `10px ${theme.font}`;
  ctx.fillStyle = theme.muted;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(title, side.x + 12, top + 6);
  rows.forEach(([label, value, strong], i) => {
    const y = top + 24 + i * lh;
    ctx.font = `11px ${theme.font}`;
    ctx.textAlign = "left";
    ctx.fillStyle = strong ? theme.text : theme.muted;
    ctx.fillText(label, side.x + 12, y);
    ctx.textAlign = "right";
    ctx.font = `${strong ? "700 " : ""}11px ${theme.font}`;
    ctx.fillStyle = strong ? theme.accent : theme.text;
    ctx.fillText(value, side.x + side.w - 12, y);
  });
  return top - 10;
}

function drawHud(scene: Scene, bits: string[]) {
  const { ctx, theme } = scene;
  ctx.font = `11px ${theme.font}`;
  ctx.fillStyle = theme.muted;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  let text = bits.join(" · ");
  const max = scene.width - 2 * PAD;
  while (text.length > 8 && ctx.measureText(text).width > max) text = text.slice(0, -2);
  ctx.fillText(text, PAD, HUD_Y);
}

function drawAnswer(scene: Scene, t: number, text: string) {
  const { ctx, theme, plane } = scene;
  const from = scene.schedule.answerAt;
  if (t < from) return;
  const p = ease(clamp((t - from) / 0.6, 0, 1));
  ctx.font = `700 17px ${theme.font}`;
  const w = Math.min(plane.w - 20, Math.max(220, ctx.measureText(text).width + 40));
  const h = 46;
  const x = plane.x + (plane.w - w) / 2;
  const y = plane.y + plane.h / 2 - h / 2;
  ctx.save();
  ctx.globalAlpha = p;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fillStyle = theme.surface;
  ctx.fill();
  ctx.strokeStyle = theme.accent;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = theme.accent;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, x + w / 2, y + h / 2 + 1);
  ctx.restore();
}

function arrow(ctx: CanvasRenderingContext2D, ax: number, ay: number, bx: number, by: number, head: number, bend = 0) {
  const mx = (ax + bx) / 2 - (by - ay) * bend;
  const my = (ay + by) / 2 + (bx - ax) * bend;
  ctx.beginPath();
  ctx.moveTo(ax, ay);
  ctx.quadraticCurveTo(mx, my, bx, by);
  ctx.stroke();
  const angle = Math.atan2(by - my, bx - mx);
  ctx.beginPath();
  ctx.moveTo(bx, by);
  ctx.lineTo(bx - head * Math.cos(angle - 0.45), by - head * Math.sin(angle - 0.45));
  ctx.lineTo(bx - head * Math.cos(angle + 0.45), by - head * Math.sin(angle + 0.45));
  ctx.closePath();
  ctx.fill();
}

// --- the board ---------------------------------------------------------------------------------------

interface Geo {
  x0: number;
  y0: number;
  cell: number;
  rows: number;
  cols: number;
}

function geoOf(scene: Scene): Geo {
  const { plane, model } = scene;
  const { rows, cols } = model.board;
  // Arnau's calls can land a row past the end: room for it under the board.
  const ghost = model.kind === "arnau" ? 0.9 : 0;
  const cell = clamp(Math.min((plane.w - 12) / cols, (plane.h - 12) / (rows + ghost)), 2, 56);
  return {
    cell,
    rows,
    cols,
    x0: plane.x + (plane.w - cols * cell) / 2,
    y0: plane.y + (plane.h - (rows + ghost) * cell) / 2,
  };
}

const centerOf = (g: Geo, pos: number): [number, number] => [g.x0 + ((pos % g.cols) + 0.5) * g.cell, g.y0 + (Math.floor(pos / g.cols) + 0.5) * g.cell];

const SIDE_LIST: [number, number, number][] = [
  [UP, 0, -1],
  [RIGHT, 1, 0],
  [DOWN, 0, 1],
  [LEFT, -1, 0],
];

function drawShape(ctx: CanvasRenderingContext2D, x: number, y: number, cell: number, sides: number) {
  ctx.beginPath();
  for (const [bit, dx, dy] of SIDE_LIST) {
    if (!(sides & bit)) continue;
    ctx.moveTo(x, y);
    ctx.lineTo(x + (dx * cell) / 2, y + (dy * cell) / 2);
  }
  ctx.stroke();
}

/** Every tile: obstructions, traces as read, damaged dots, and the ones settled by now in the accent. */
function drawBoard(scene: Scene, g: Geo, settled: (pos: number) => boolean, sidesOf: (pos: number) => number, fresh: (pos: number) => number) {
  const { ctx, theme, model, read } = scene;
  const { cell } = g;
  const n = g.rows * g.cols;
  // Dotted grid at the corners.
  if (cell >= 10) {
    ctx.fillStyle = theme.gridDot;
    for (let r = 0; r <= g.rows; r++) for (let c = 0; c <= g.cols; c++) ctx.fillRect(g.x0 + c * cell - 1, g.y0 + r * cell - 1, 2, 2);
  }
  ctx.strokeStyle = theme.border;
  ctx.lineWidth = 1;
  ctx.strokeRect(g.x0 + 0.5, g.y0 + 0.5, g.cols * cell - 1, g.rows * cell - 1);
  const lw = clamp(cell * 0.11, 1, 4);
  ctx.lineCap = "round";
  // Obstructions: hatched.
  ctx.save();
  ctx.strokeStyle = theme.muted;
  ctx.lineWidth = clamp(cell * 0.04, 0.6, 1.4);
  ctx.beginPath();
  for (let p = 0; p < n; p++) {
    if (model.board.chars[p] !== "#") continue;
    const x = g.x0 + (p % g.cols) * cell;
    const y = g.y0 + Math.floor(p / g.cols) * cell;
    ctx.rect(x + 1.5, y + 1.5, cell - 3, cell - 3);
    const steps = cell >= 14 ? 3 : 1;
    for (let s = 1; s <= steps; s++) {
      const f = s / (steps + 1);
      ctx.moveTo(x + 1.5 + (cell - 3) * f, y + 1.5);
      ctx.lineTo(x + 1.5, y + 1.5 + (cell - 3) * f);
      ctx.moveTo(x + cell - 1.5, y + 1.5 + (cell - 3) * f);
      ctx.lineTo(x + 1.5 + (cell - 3) * f, y + cell - 1.5);
    }
  }
  ctx.stroke();
  ctx.restore();
  // Traces as read.
  ctx.strokeStyle = theme.text;
  ctx.lineWidth = lw;
  ctx.globalAlpha = 0.72;
  for (let p = 0; p < n; p++) {
    if (!read[p]) continue;
    const [x, y] = centerOf(g, p);
    drawShape(ctx, x, y, cell, read[p]!);
  }
  ctx.globalAlpha = 1;
  // Damaged tiles: a dot until settled.
  for (let p = 0; p < n; p++) {
    if (model.board.chars[p] !== ".") continue;
    const [x, y] = centerOf(g, p);
    if (settled(p)) {
      const f = fresh(p);
      if (f > 0) {
        ctx.globalAlpha = f;
        ctx.fillStyle = theme.inkTint;
        ctx.fillRect(x - cell / 2 + 1, y - cell / 2 + 1, cell - 2, cell - 2);
        ctx.globalAlpha = 1;
      }
      ctx.strokeStyle = theme.accent;
      ctx.lineWidth = lw * 1.15;
      drawShape(ctx, x, y, cell, sidesOf(p));
    } else {
      ctx.fillStyle = theme.muted;
      ctx.globalAlpha = 0.6;
      ctx.beginPath();
      ctx.arc(x, y, clamp(cell * 0.06, 0.8, 2.6), 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }
  ctx.lineCap = "butt";
}

/** The sides a look read: a stub for a link (1), a bar for a block (-1), a ring for unknown (0); `upto` of them so far. */
function drawSides(scene: Scene, g: Geo, pos: number, marks: number[], upto: number) {
  const { ctx, theme } = scene;
  const [x, y] = centerOf(g, pos);
  const c = g.cell;
  ctx.lineCap = "round";
  marks.slice(0, upto).forEach((mark, i) => {
    const [, dx, dy] = SIDE_LIST[i]!;
    const ex = x + (dx * c) / 2;
    const ey = y + (dy * c) / 2;
    if (mark === 1) {
      ctx.strokeStyle = theme.accent;
      ctx.lineWidth = clamp(c * 0.1, 1.2, 3.5);
      ctx.beginPath();
      ctx.moveTo(ex + dx * c * 0.18, ey + dy * c * 0.18);
      ctx.lineTo(ex - dx * c * 0.22, ey - dy * c * 0.22);
      ctx.stroke();
    } else if (mark === -1) {
      ctx.strokeStyle = theme.text;
      ctx.lineWidth = clamp(c * 0.08, 1.2, 3);
      ctx.beginPath();
      const bx = ex - dx * c * 0.06;
      const by = ey - dy * c * 0.06;
      ctx.moveTo(bx - dy * c * 0.22, by - dx * c * 0.22);
      ctx.lineTo(bx + dy * c * 0.22, by + dx * c * 0.22);
      ctx.stroke();
    } else {
      ctx.strokeStyle = theme.muted;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(ex - dx * c * 0.1, ey - dy * c * 0.1, clamp(c * 0.07, 1.5, 4), 0, Math.PI * 2);
      ctx.stroke();
    }
  });
  ctx.lineCap = "butt";
}

function outline(scene: Scene, g: Geo, pos: number, color: string, width = 2, dash?: number[]) {
  const { ctx } = scene;
  const x = g.x0 + (pos % g.cols) * g.cell;
  const y = g.y0 + Math.floor(pos / g.cols) * g.cell;
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  if (dash) ctx.setLineDash(dash);
  ctx.strokeRect(x + 1, y + 1, g.cell - 2, g.cell - 2);
  ctx.setLineDash([]);
}

/** Where the sum is: every tile in reading order, the traces adding their time. */
interface SumState {
  /** Tiles visited so far. */
  visited: number;
  /** Traces added so far. */
  added: number;
  total: number;
  /** The last tile visited, and its add if it is a trace. */
  tile: number;
  add?: Add;
}

function sumState(adds: Add[], tiles: number, frac: number): SumState {
  const visited = Math.min(tiles, Math.floor(frac * tiles));
  let lo = 0;
  let hi = adds.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (adds[mid]!.pos < visited) lo = mid + 1;
    else hi = mid;
  }
  const last = adds[lo - 1];
  return { visited, added: lo, total: last?.total ?? 0, tile: visited - 1, add: last && last.pos === visited - 1 ? last : undefined };
}

/** The sum so far: added tiles tinted, the current one outlined. */
function drawSum(scene: Scene, g: Geo, adds: Add[], s: SumState, detail: boolean) {
  const { ctx, theme } = scene;
  ctx.fillStyle = theme.accent;
  ctx.globalAlpha = 0.1;
  for (let k = 0; k < s.added; k++) {
    const p = adds[k]!.pos;
    ctx.fillRect(g.x0 + (p % g.cols) * g.cell + 1, g.y0 + Math.floor(p / g.cols) * g.cell + 1, g.cell - 2, g.cell - 2);
  }
  ctx.globalAlpha = 1;
  if (s.tile >= 0 && s.visited < g.rows * g.cols) {
    outline(scene, g, s.tile, s.add ? theme.accent : theme.muted, s.add ? 2 : 1.2);
    if (s.add && (detail || g.cell >= 14)) {
      const [x, y] = centerOf(g, s.tile);
      drawLabel(scene, `+${s.add.base} × ${fmt(s.add.factor)}`, x, y - g.cell / 2 - 10, "center", theme.accent, 10);
    }
  }
}

// --- Arnau ----------------------------------------------------------------------------------------------

const arnauValue = (v: number | undefined) => (v === undefined ? "undefined" : v <= 0 ? String(v) : `0b${v.toString(2).padStart(4, "0")}`);
const arnauShape = (v: number | undefined) => (v === undefined ? "undefined" : v === -1 ? "#" : v === 0 ? "." : (CHAR_OF[sidesOfArnau(v)] ?? "?"));
const conns = (c: readonly number[]) => `[${c.join(",")}]`;

/** How a neighbour call is named in `findNeighbours`. */
function stepName(m: ArnauModel, from: number, to: number): string {
  const d = to - from;
  return d === -m.width ? "pos-width" : d === 1 ? "pos+1" : d === m.width ? "pos+width" : d === -1 ? "pos-1" : `${d}`;
}

interface ArnauNow {
  /** The call shown, or -1 before the first / after the last. */
  k: number;
  phase: ArnauPhase;
  local: number;
  /** Whether the shown call's settle has happened. */
  setDone: boolean;
}

function arnauNow(scene: Scene, m: ArnauModel, t: number): ArnauNow {
  const { beat, frac } = beatAt(scene.schedule, t);
  if (beat.kind !== "call") return { k: beat.kind === "intro" || beat.kind === "parse" ? -1 : m.calls.length, phase: "call", local: 0, setDone: true };
  const call = m.calls[beat.i]!;
  const phases = ARNAU_PHASES[arnauKind(call)];
  const { name, local } = phaseIn<ArnauPhase>(phases, frac);
  return { k: beat.i, phase: name, local, setDone: call.bits !== undefined && reached<ArnauPhase>(phases, name, "set") };
}

function drawArnau(scene: Scene, t: number, m: ArnauModel) {
  const { ctx, theme } = scene;
  const g = geoOf(scene);
  const { beat } = beatAt(scene.schedule, t);
  const now = arnauNow(scene, m, t);
  const detail = beat.detail;
  const settledAt = (p: number) => {
    const s = m.settledBy[p]!;
    return s >= 0 && (s < now.k || (s === now.k && now.setDone));
  };
  const freshFor = (p: number) => {
    const s = m.settledBy[p]!;
    const age = now.k - s;
    return age < 0 ? 0 : clamp(1 - age / (detail ? 20 : 60), 0, 1);
  };
  drawBoard(scene, g, settledAt, (p) => sidesOfArnau(m.final[p]!), freshFor);

  // The ghost row past the end.
  if (g.cell >= 6) {
    const y = g.y0 + g.rows * g.cell + g.cell * 0.15;
    ctx.strokeStyle = theme.border;
    ctx.setLineDash([3, 3]);
    ctx.strokeRect(g.x0 + 0.5, y, g.cols * g.cell - 1, g.cell * 0.7);
    ctx.setLineDash([]);
  }

  const call = now.k >= 0 && now.k < m.calls.length ? m.calls[now.k]! : undefined;
  if (call) {
    const stack = arnauStack(m, now.k);
    // The `forEach` cursor.
    const top = m.calls[stack[0]!]!;
    if (top.pos < g.rows * g.cols) outline(scene, g, top.pos, theme.muted, 1.2, [3, 2]);
    if (detail || g.cell >= 12) {
      const [ix, iy] = centerOf(g, top.pos);
      drawLabel(scene, `i = ${top.pos}`, ix, iy - g.cell / 2 - 9, "center", theme.muted, 10);
    }
    // The stack, as a thread through the calls' tiles.
    ctx.strokeStyle = theme.accent;
    ctx.fillStyle = theme.accent;
    ctx.globalAlpha = 0.45;
    ctx.lineWidth = clamp(g.cell * 0.05, 1, 2);
    for (let s = 1; s < stack.length - 1; s++) {
      const [ax, ay] = centerOf(g, m.calls[stack[s - 1]!]!.pos);
      const [bx, by] = centerOf(g, m.calls[stack[s]!]!.pos);
      arrow(ctx, ax, ay, bx, by, clamp(g.cell * 0.15, 3, 7), m.calls[stack[s]!]!.pos - m.calls[stack[s - 1]!]!.pos === 1 && (m.calls[stack[s - 1]!]!.pos + 1) % g.cols === 0 ? 0.3 : 0);
    }
    ctx.globalAlpha = 1;
    for (const s of stack.slice(0, -1)) if (m.calls[s]!.pos < g.rows * g.cols) outline(scene, g, m.calls[s]!.pos, theme.inkSoft, 1.5);

    // This call.
    const outside = call.pos >= g.rows * g.cols;
    const [cx, cy] = centerOf(g, call.pos);
    const showCx = outside ? g.x0 + ((call.pos % g.cols) + 0.5) * g.cell : cx;
    const showCy = outside ? g.y0 + (g.rows + 0.5) * g.cell : cy;
    if (call.parent >= 0) {
      const from = m.calls[call.parent]!.pos;
      const [ax, ay] = centerOf(g, from);
      const p = now.phase === "call" ? ease(now.local) : 1;
      const wrap = call.pos - from === 1 && (from + 1) % g.cols === 0;
      ctx.strokeStyle = theme.accent;
      ctx.fillStyle = theme.accent;
      ctx.lineWidth = clamp(g.cell * 0.06, 1.2, 2.4);
      if (wrap) ctx.setLineDash([4, 3]);
      arrow(ctx, ax, ay, ax + (showCx - ax) * p, ay + (showCy - ay) * p, clamp(g.cell * 0.18, 4, 8), wrap ? 0.3 : 0);
      ctx.setLineDash([]);
      if (detail && now.phase === "call") drawLabel(scene, stepName(m, from, call.pos), (ax + showCx) / 2 + 6, (ay + showCy) / 2 - 8, "left", theme.accent, 10);
    }
    const x = showCx - g.cell / 2;
    const y = showCy - g.cell / 2;
    ctx.strokeStyle = call.value === 0 ? theme.accent : theme.muted;
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 1, y + 1, g.cell - 2, g.cell - 2);
    if (call.value !== 0 && (now.phase === "check" || !detail)) {
      // Returns at once: a grey cross.
      ctx.strokeStyle = theme.muted;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x + g.cell * 0.2, y + g.cell * 0.2);
      ctx.lineTo(x + g.cell * 0.8, y + g.cell * 0.8);
      ctx.moveTo(x + g.cell * 0.8, y + g.cell * 0.2);
      ctx.lineTo(x + g.cell * 0.2, y + g.cell * 0.8);
      ctx.stroke();
      if (detail) drawLabel(scene, `mainboard[${call.pos}] = ${arnauValue(call.value)} → return`, showCx, y + g.cell + 10, "center", theme.muted, 10);
    }
    if (call.conns) {
      const order: ArnauPhase[] = ["around", "conns", "isCandidate", "return", "limit", "includes", "set", "neighbours"];
      const at = order.indexOf(now.phase);
      const upto = !detail ? 4 : now.phase === "around" ? Math.floor(now.local * 4.999) + 1 : at > 0 ? 4 : 0;
      if (at >= 0 && !now.setDone) drawSides(scene, g, call.pos, call.conns, upto);
      if (detail && at >= 1 && !now.setDone) drawLabel(scene, `conns = ${conns(call.conns)}`, cx, y + g.cell + 10, "center", theme.accent, 10);
      if (detail && now.phase === "return") drawLabel(scene, `c = ${call.c}, b = ${call.b} → return`, cx, y - 10, "center", theme.muted, 10);
    }
    if (call.neighbours && now.phase === "neighbours") {
      // The calls to come, in `findNeighbours` order.
      const p = clamp(now.local * 1.4, 0, 1);
      ctx.globalAlpha = 0.7;
      call.neighbours.forEach((nb, j) => {
        if (j / call.neighbours!.length > p) return;
        const off = nb >= g.rows * g.cols;
        const nx = off ? g.x0 + ((nb % g.cols) + 0.5) * g.cell : centerOf(g, nb)[0];
        const ny = off ? g.y0 + (g.rows + 0.5) * g.cell : centerOf(g, nb)[1];
        ctx.fillStyle = theme.accent;
        ctx.beginPath();
        ctx.arc(nx, ny, clamp(g.cell * 0.09, 2, 5), 0, Math.PI * 2);
        ctx.fill();
        if (detail && g.cell >= 22) {
          ctx.font = `${Math.round(clamp(g.cell * 0.22, 8, 11))}px ${theme.font}`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(String(j + 1), nx + g.cell * 0.22, ny - g.cell * 0.22);
        }
        if (off && detail) drawLabel(scene, "undefined", nx, ny + g.cell * 0.55, "center", theme.muted, 9);
      });
      ctx.globalAlpha = 1;
    }
    if (outside && (detail || g.cell >= 10)) drawLabel(scene, `mainboard[${call.pos}] = undefined`, showCx, showCy + g.cell * 0.6, "center", theme.muted, 9);
  }

  if (beat.kind === "sum" || beat.kind === "answer") drawSum(scene, g, m.adds, sumAt(scene, m, t), beat.detail);
  drawArnauPanel(scene, t, m, now);
  const { rows, cols } = m.board;
  const damaged = m.board.chars.filter((c) => c === ".").length;
  drawHud(scene, [`${rows}×${cols} BOARD`, `${m.board.chars.filter((c) => c === "#").length} #`, `${damaged} DAMAGED`, `${m.counts.settled} SETTLED`, "forEach, THEN setCandidate RECURSES"]);
  drawAnswer(scene, t, String(m.printTime));
  scene.status(arnauStatus(scene, t, m, now));
}

const tilesOf = (m: Day9Model) => m.board.rows * m.board.cols;
/** The sum at time t (everything once the answer is out). */
function sumAt(scene: Scene, m: Day9Model, t: number): SumState {
  const { beat, frac } = beatAt(scene.schedule, t);
  return sumState(m.adds, tilesOf(m), beat.kind === "sum" ? frac : 1);
}

function arnauStatus(scene: Scene, t: number, m: ArnauModel, now: ArnauNow): string {
  const { beat, frac } = beatAt(scene.schedule, t);
  if (t >= scene.schedule.answerAt) return `Answer: ${m.printTime}`;
  if (beat.kind === "sum") {
    const s = sumState(m.adds, tilesOf(m), frac);
    return `i = ${Math.max(0, s.tile)} · ${s.added} / ${m.adds.length} traces · add = ${fmt(s.total)}`;
  }
  if (now.k < 0) return "reading the board";
  const call = m.calls[now.k]!;
  const done = now.k + 1;
  return `i = ${m.calls[arnauStack(m, now.k)[0]!]!.pos} · depth ${call.depth} · call ${fmt(done)} / ${fmt(m.calls.length)} · settled ${scene.tallies.d[now.k]! - (now.setDone || call.bits === undefined ? 0 : 1)}`;
}

function drawArnauPanel(scene: Scene, t: number, m: ArnauModel, now: ArnauNow) {
  const { theme } = scene;
  drawPanelBox(scene);
  const k = clamp(now.k, -1, m.calls.length - 1);
  const ta = scene.tallies;
  const before = now.k >= 0 && now.k < m.calls.length && !now.setDone && m.calls[now.k]!.bits !== undefined ? 1 : 0;
  const settled = k >= 0 ? ta.d[k]! - before : 0;
  const looks = k >= 0 ? ta.c[k]! : 0;
  const returned = k >= 0 ? ta.a[k]! : 0;
  const outside = k >= 0 ? ta.b[k]! : 0;
  const counters: [string, string, boolean?][] = [
    ["setCandidate calls", fmt(k + 1), true],
    ["  return at once (not 0)", fmt(returned)],
    ["    undefined (past the end)", fmt(outside)],
    ["  blocksAndConnects", fmt(looks)],
    ["settled", fmt(settled), true],
    ["new arrays", fmt(2 * looks + 2 * settled)],
    ["  Object.values(Connections)", fmt(settled)],
  ];
  const bottom = drawCounters(scene, "work so far", counters);
  const rows = new Rows(scene, bottom - 14);
  rows.line("day9-1-arnau.ts · call stack", theme.muted, 10);
  rows.gap(2);
  const { beat } = beatAt(scene.schedule, t);
  if (beat.kind === "intro" || beat.kind === "parse") {
    rows.line(`width = ${m.width}, length = ${m.length}`);
    rows.line("mainboard = [...input].map(…)", theme.muted);
    rows.line(`# -1 · . 0 · traces N E S W = 8 4 2 1`, theme.muted, 10);
    return;
  }
  if (beat.kind === "sum" || beat.kind === "answer") {
    const s = sumAt(scene, m, t);
    rows.line("mainboard.reduce(printTimeValue)", theme.text);
    rows.line("(1 + x + y * 1000) * Values[n]", theme.muted, 10);
    rows.gap(4);
    if (s.tile >= 0) rows.line(s.add ? `i = ${s.tile}: ${s.add.base} × ${fmt(s.add.factor)}` : `i = ${s.tile}: ${arnauValue(m.final[s.tile])} not in Values → 0`, theme.muted);
    rows.line(`add = ${fmt(s.total)}`, theme.accent, 12, true);
    return;
  }
  const call = m.calls[now.k]!;
  const stack = arnauStack(m, now.k);
  const room = Math.max(2, Math.floor((bottom - 14 - rows.y - 120) / 17));
  const shown = stack.length > room ? [stack[0]!, -1, ...stack.slice(stack.length - room + 2)] : stack;
  for (const s of shown) {
    if (s === -1) {
      rows.line(`  … ${stack.length - room + 1} more`, theme.muted, 10);
      continue;
    }
    const c = m.calls[s]!;
    const label = c.parent < 0 ? `forEach i = ${c.pos}` : `${" ".repeat(Math.min(c.depth, 3))}${c.depth}: setCandidate(${c.pos}) ${stepName(m, m.calls[c.parent]!.pos, c.pos)}`;
    rows.line(s === now.k ? `${label}` : label, s === now.k ? theme.accent : theme.text, 11, s === now.k);
  }
  rows.gap(6);
  rows.line(`mainboard[${call.pos}] = ${arnauValue(call.value)}${call.value !== 0 ? "  → return" : ""}`, call.value === 0 ? theme.text : theme.muted);
  if (!call.conns) return;
  const phases = ARNAU_PHASES[arnauKind(call)];
  const is = (p: ArnauPhase) => reached<ArnauPhase>(phases, now.phase, p);
  if (is("around")) rows.line(`conns = ${is("conns") ? conns(call.conns) : "…"}`, theme.text);
  if (is("isCandidate")) rows.line(`c = ${call.c}, b = ${call.b}  → ${call.c === 2 || call.b === 2 ? "isCandidate" : "return"}`, call.c === 2 || call.b === 2 ? theme.accent : theme.muted);
  if (call.bits === undefined) return;
  if (is("limit")) rows.line(`limitTypeBlocked = ${call.limitTypeBlocked}, bits = ${arnauValue(call.bits)}`, theme.text);
  if (is("includes")) {
    const scan = now.phase === "includes" ? Math.min(call.foundAt!, Math.floor(now.local * (call.foundAt! + 1.5))) : call.foundAt!;
    rows.line(`Object.values(Connections), a new array:`, theme.muted, 10);
    const vals = CONNECTION_VALUES.map((v, j) => (j === scan ? `‹${arnauValue(v)}›` : j < scan ? arnauValue(v) : arnauValue(v)));
    rows.line(`[${vals.slice(0, 4).join(",")},`, theme.text, 10);
    rows.line(` ${vals.slice(4).join(",")}]  .includes → ${scan === call.foundAt ? "true" : "…"}`, theme.text, 10);
  }
  if (is("set")) rows.line(`mainboard[${call.pos}] = ${arnauValue(call.bits)}  (${arnauShape(call.bits)})`, theme.accent, 11, true);
  if (is("neighbours")) rows.line(`findNeighbours → [${call.neighbours!.join(",")}]`, theme.text, 10);
}

function traceArnau(scene: Scene, t: number, m: ArnauModel): Trace {
  const code = CODE["1:arnau"];
  const { beat, frac } = beatAt(scene.schedule, t);
  if (beat.kind === "intro") return { line: code.read };
  if (beat.kind === "parse") return { line: code.parse, vars: { width: m.width, length: m.length } };
  if (beat.kind === "sum") {
    const s = sumState(m.adds, tilesOf(m), frac);
    if (s.tile < 0) return { line: code.reduce, vars: { add: 0 } };
    const i = s.tile;
    if (!s.add) return { line: code.zero, vars: { n: arnauValue(m.final[i]), i } };
    return { line: code.value, vars: { n: arnauValue(m.final[i]), i, x: Math.trunc(i / m.width), y: i % m.width, add: s.total - s.add.base * s.add.factor } };
  }
  if (beat.kind === "answer") return { line: code.log, vars: { printTime: m.printTime } };
  const call = m.calls[beat.i]!;
  const { name } = phaseIn<ArnauPhase>(ARNAU_PHASES[arnauKind(call)], frac);
  const pos = call.pos;
  switch (name) {
    case "call":
      return call.parent < 0 ? { line: code.forEach, vars: { i: pos } } : { line: code.recurse, vars: { neigbour: pos } };
    case "check":
      return { line: code.check, vars: { pos, "mainboard[pos]": arnauValue(call.value) } };
    case "around": {
      const [N, E, S, W] = call.around!;
      return { line: code.around, vars: { pos, x: Math.trunc(pos / m.width), y: pos % m.width, N: arnauValue(N), E: arnauValue(E), S: arnauValue(S), W: arnauValue(W) } };
    }
    case "conns":
      return { line: code.conns, vars: { pos, conns: conns(call.conns!) } };
    case "isCandidate":
      return { line: code.isCandidate, vars: { c: call.c!, b: call.b! } };
    case "return":
      return { line: code.notCandidate, vars: { pos, conns: conns(call.conns!) } };
    case "limit":
      return { line: code.limit, vars: { conns: conns(call.conns!), limitTypeBlocked: String(call.limitTypeBlocked) } };
    case "includes":
      return { line: code.includes, vars: { bits: arnauValue(call.bits) } };
    case "set":
      return { line: code.set, vars: { pos, "mainboard[pos]": arnauValue(call.bits) } };
    case "neighbours":
      return { line: code.neighbours, vars: { pos, neighbours: `[${call.neighbours!.join(",")}]` } };
  }
}

// --- the reference ---------------------------------------------------------------------------------------

const MASK_NAMES: [number, string][] = [
  [UP, "UP"],
  [RIGHT, "RIGHT"],
  [DOWN, "DOWN"],
  [LEFT, "LEFT"],
];
const maskName = (m: number) => (m === 0 ? "0" : MASK_NAMES.filter(([b]) => m & b).map(([, n]) => n).join("|"));
/** A tile for the panel: the file's constant, or the trace's character. */
const shortTile = (v: number) => (v === 0 ? "UNKNOWN" : v === OBSTRUCTION ? "OBSTRUCTION" : (CHAR_OF[v] ?? "?"));
const tileName = (v: number) => (v === 0 ? "UNKNOWN" : v === OBSTRUCTION ? "OBSTRUCTION" : `${maskName(v)} (${CHAR_OF[v] ?? "?"})`);

interface RefNow {
  /** The pop shown: -1 before the first, pops.length after the last. */
  k: number;
  phase: RefPhase;
  local: number;
  /** Initial pushes shown so far (all of them after the init beat). */
  initShown: number;
  setDone: boolean;
  /** Pushes of this pop shown so far. */
  pushedShown: number;
}

function refNow(scene: Scene, m: ReferenceModel, t: number): RefNow {
  const { beat, frac } = beatAt(scene.schedule, t);
  if (beat.kind === "intro" || beat.kind === "parse") return { k: -1, phase: "pop", local: 0, initShown: 0, setDone: false, pushedShown: 0 };
  if (beat.kind === "init") return { k: -1, phase: "pop", local: 0, initShown: Math.floor(m.initial.length * clamp(frac / 0.9, 0, 1)), setDone: false, pushedShown: 0 };
  if (beat.kind !== "pop") return { k: m.pops.length, phase: "pop", local: 0, initShown: m.initial.length, setDone: true, pushedShown: 0 };
  const pop = m.pops[beat.i]!;
  const phases = REF_PHASES[refKind(pop)];
  const { name, local } = phaseIn<RefPhase>(phases, frac);
  const pushedShown = name === "push" ? Math.min(pop.pushed!.length, Math.floor(local * (pop.pushed!.length + 0.999) + (beat.detail ? 0 : pop.pushed!.length))) : 0;
  return { k: beat.i, phase: name, local, initShown: m.initial.length, setDone: pop.pushed !== undefined && reached<RefPhase>(phases, name, "set"), pushedShown };
}

/** Entries on `pending` at this instant, bottom first. */
function pendingNow(m: ReferenceModel, now: RefNow): { pos: number; index: number; slot: number }[] {
  if (now.k < 0) return m.entries.slice(0, now.initShown);
  const out = m.entries.filter((e) => {
    if (e.pushedAt > now.k) return false;
    if (e.pushedAt === now.k) return false;
    return e.poppedAt > now.k || (e.poppedAt === now.k && now.phase === "pop" && now.local < 0.5);
  });
  if (now.k < m.pops.length && now.pushedShown > 0) {
    const pushed = m.entries.filter((e) => e.pushedAt === now.k).slice(0, now.pushedShown);
    out.push(...pushed);
  }
  return out.sort((a, b) => a.slot - b.slot);
}

function drawReference(scene: Scene, t: number, m: ReferenceModel) {
  const { ctx, theme } = scene;
  const g = geoOf(scene);
  const { beat } = beatAt(scene.schedule, t);
  const now = refNow(scene, m, t);
  const detail = beat.detail;
  const settledAt = (p: number) => {
    const s = m.settledBy[p]!;
    return s >= 0 && (s < now.k || (s === now.k && now.setDone));
  };
  const freshFor = (p: number) => {
    const age = now.k - m.settledBy[p]!;
    return age < 0 ? 0 : clamp(1 - age / (detail ? 20 : 60), 0, 1);
  };
  drawBoard(scene, g, settledAt, (p) => m.final[p]!, freshFor);

  // `pending`: a ring per entry (a thicker one for a tile on it twice).
  const pending = pendingNow(m, now);
  if (beat.kind !== "sum" && beat.kind !== "answer") {
    const copies = new Map<number, number>();
    for (const e of pending) copies.set(e.pos, (copies.get(e.pos) ?? 0) + 1);
    ctx.strokeStyle = theme.accent;
    for (const [pos, n] of copies) {
      const [x, y] = centerOf(g, pos);
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = n > 1 ? 2.2 : 1;
      ctx.beginPath();
      ctx.arc(x, y, clamp(g.cell * 0.3, 2, 14), 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // The top of the stack.
    const top = pending.at(-1);
    if (top && (now.k < 0 || now.phase !== "pop")) {
      const [x, y] = centerOf(g, top.pos);
      if (detail || g.cell >= 12) drawLabel(scene, "top", x, y + g.cell / 2 + 8, "center", theme.muted, 9);
    }
  }

  if (now.k >= 0 && now.k < m.pops.length) {
    const pop = m.pops[now.k]!;
    const [x, y] = centerOf(g, pop.pos);
    outline(scene, g, pop.pos, pop.stale ? theme.muted : theme.accent, 2);
    if (pop.stale && (now.phase === "stale" || !detail)) {
      if (detail) drawLabel(scene, `tiles[${pop.index}] = ${tileName(m.final[pop.pos]!).split(" ")[0]} → continue`, x, y + g.cell / 2 + 10, "center", theme.muted, 10);
    }
    if (pop.around && !now.setDone) {
      const marks = [UP, RIGHT, DOWN, LEFT].map((bit) => (pop.linked! & bit ? 1 : pop.blocked! & bit ? -1 : 0));
      const phases = REF_PHASES[refKind(pop)];
      const upto = !detail ? 4 : now.phase === "around" ? Math.floor(now.local * 4.999) + 1 : reached<RefPhase>(phases, now.phase, "around") ? 4 : 0;
      drawSides(scene, g, pop.pos, marks, upto);
      if (detail && reached<RefPhase>(phases, now.phase, "masks")) drawLabel(scene, `linked = ${maskName(pop.linked!)}, blocked = ${maskName(pop.blocked!)}`, x, y + g.cell / 2 + 10, "center", theme.accent, 10);
      if (detail && now.phase === "skip") drawLabel(scene, "shape = UNKNOWN → continue", x, y - g.cell / 2 - 10, "center", theme.muted, 10);
    }
    if (pop.pushed && now.phase === "push") {
      ctx.strokeStyle = theme.accent;
      ctx.fillStyle = theme.accent;
      ctx.lineWidth = clamp(g.cell * 0.05, 1, 2);
      for (const p of pop.pushed.slice(0, now.pushedShown)) {
        const [bx, by] = centerOf(g, p.pos);
        arrow(ctx, x, y, x + (bx - x) * 0.7, y + (by - y) * 0.7, clamp(g.cell * 0.15, 3, 7));
      }
    }
  }

  if (beat.kind === "sum" || beat.kind === "answer") drawSum(scene, g, m.adds, sumAt(scene, m, t), beat.detail);
  drawReferencePanel(scene, t, m, now, pending);
  const { rows, cols } = m.board;
  drawHud(scene, [`${rows}×${cols} BOARD`, `${m.board.chars.filter((c) => c === "#").length} #`, `${m.initial.length} DAMAGED`, `${m.counts.settled} SETTLED`, "pending: LAST IN, FIRST OUT"]);
  drawAnswer(scene, t, String(m.total));
  scene.status(refStatus(scene, t, m, now, pending.length));
}

function refStatus(scene: Scene, t: number, m: ReferenceModel, now: RefNow, size: number): string {
  const { beat, frac } = beatAt(scene.schedule, t);
  if (t >= scene.schedule.answerAt) return `Answer: ${m.total}`;
  if (beat.kind === "sum") {
    const s = sumState(m.adds, tilesOf(m), frac);
    const tile = Math.max(0, s.tile);
    return `row ${Math.floor(tile / m.cols)}, col ${tile % m.cols} · ${s.added} / ${m.adds.length} traces · total = ${fmt(s.total)}`;
  }
  if (now.k < 0) return beat.kind === "init" ? `pushing every UNKNOWN tile · size = ${now.initShown}` : "reading the board";
  const settled = scene.tallies.d[now.k]! - (m.pops[now.k]!.pushed && !now.setDone ? 1 : 0);
  return `size = ${size} · pop ${fmt(now.k + 1)} / ${fmt(m.pops.length)} · settled ${settled}`;
}

function drawReferencePanel(scene: Scene, t: number, m: ReferenceModel, now: RefNow, pending: { pos: number; index: number; slot: number }[]) {
  const { theme } = scene;
  drawPanelBox(scene);
  const k = clamp(now.k, -1, m.pops.length - 1);
  const ta = scene.tallies;
  const pushes = k >= 0 ? ta.a[k]! - (now.k < m.pops.length && now.k >= 0 ? (m.pops[now.k]!.pushed?.length ?? 0) - now.pushedShown : 0) : now.initShown;
  const before = now.k >= 0 && now.k < m.pops.length && m.pops[now.k]!.pushed && !now.setDone ? 1 : 0;
  const counters: [string, string, boolean?][] = [
    ["pushes", fmt(pushes), true],
    ["pops", fmt(k + 1), true],
    ["  settled already (continue)", fmt(k >= 0 ? ta.b[k]! : 0)],
    ["  deduceShape", fmt(k >= 0 ? ta.c[k]! : 0)],
    ["settled", fmt(k >= 0 ? ta.d[k]! - before : 0), true],
    ["new arrays", "0"],
    ["most on pending", fmt(k >= 0 ? ta.e[k]! : now.initShown)],
  ];
  const bottom = drawCounters(scene, "work so far", counters);
  const rows = new Rows(scene, bottom - 14);
  rows.line("day9-1-reference.ts · pending", theme.muted, 10);
  rows.gap(2);
  const { beat } = beatAt(scene.schedule, t);
  if (beat.kind === "intro" || beat.kind === "parse") {
    rows.line(`rows = ${m.rows}, cols = ${m.cols}, stride = ${m.stride}`);
    rows.line("framed by a ring of OBSTRUCTION", theme.muted, 10);
    return;
  }
  if (beat.kind === "sum" || beat.kind === "answer") {
    const s = sumAt(scene, m, t);
    rows.line("totalPrintTime(board)", theme.text);
    rows.line("PRINT_TIME × (1 + row + 1000 × col)", theme.muted, 10);
    rows.gap(4);
    if (s.tile >= 0) rows.line(`row ${Math.floor(s.tile / m.cols)}, col ${s.tile % m.cols}: ${s.add ? `${s.add.base} × ${fmt(s.add.factor)}` : "PRINT_TIME 0"}`, theme.muted);
    rows.line(`total = ${fmt(s.total)}`, theme.accent, 12, true);
    return;
  }
  rows.line(`size = ${pending.length}`, theme.text, 11, true);
  const pop = now.k >= 0 && now.k < m.pops.length ? m.pops[now.k] : undefined;
  const detailRows = pop ? 8 : 0;
  const room = Math.max(2, Math.floor((bottom - 14 - rows.y) / 17) - detailRows);
  const top = pending.slice(-room).reverse();
  if (pop && now.phase === "pop" && now.local < 0.5) {
    // Leaving the stack.
  }
  top.forEach((e, j) => rows.line(`pending[${e.slot}] = ${e.index}  (row ${Math.floor(e.pos / m.cols)}, col ${e.pos % m.cols})`, j === 0 ? theme.accent : theme.text, 10, j === 0));
  if (pending.length > top.length) rows.line(`  … ${pending.length - top.length} below`, theme.muted, 10);
  if (!pop) return;
  rows.gap(6);
  rows.line(`index = ${pop.index}  (row ${Math.floor(pop.pos / m.cols)}, col ${pop.pos % m.cols})`, theme.accent, 11, true);
  if (pop.stale) {
    rows.line(`tiles[index] = ${tileName(m.final[pop.pos]!)} → continue`, theme.muted, 10);
    return;
  }
  const phases = REF_PHASES[refKind(pop)];
  const is = (p: RefPhase) => reached<RefPhase>(phases, now.phase, p);
  if (is("around")) {
    const [u, r, d, l] = pop.around!;
    rows.line(`up ${shortTile(u)}, right ${shortTile(r)},`, theme.text, 10);
    rows.line(`down ${shortTile(d)}, left ${shortTile(l)}`, theme.text, 10);
  }
  if (is("masks")) {
    rows.line(`known = ${maskName(pop.known!)}`, theme.text, 10);
    rows.line(`linked = ${maskName(pop.linked!)}, blocked = ${maskName(pop.blocked!)}`, theme.text, 10);
  }
  if (is("rule")) rows.line(pop.rule ? `bitCount(${pop.rule}) === 2 → ${tileName(pop.shape!)}` : "neither has 2 → UNKNOWN", pop.rule ? theme.accent : theme.muted, 10);
  if (is("push")) rows.line(`push ${pop.pushed!.length ? pop.pushed!.map((p) => p.index).join(", ") : "nothing"} (UNKNOWN neighbours)`, theme.text, 10);
}

function traceReference(scene: Scene, t: number, m: ReferenceModel): Trace {
  const code = CODE["1:reference"];
  const { beat, frac } = beatAt(scene.schedule, t);
  if (beat.kind === "intro") return { line: code.read };
  if (beat.kind === "parse") return { line: code.parse, vars: { rows: m.rows, cols: m.cols, stride: m.stride } };
  if (beat.kind === "init") {
    const shown = Math.max(1, Math.floor(m.initial.length * clamp(frac / 0.9, 0, 1)));
    const e = m.entries[Math.min(shown, m.initial.length) - 1];
    return { line: code.init, vars: e ? { index: e.index, size: Math.min(shown, m.initial.length) } : { size: 0 } };
  }
  if (beat.kind === "sum") {
    const s = sumState(m.adds, tilesOf(m), frac);
    const tile = Math.max(0, s.tile);
    return { line: code.sum, vars: { row: Math.floor(tile / m.cols), col: tile % m.cols, total: s.total } };
  }
  if (beat.kind === "answer") return { line: code.log, vars: { "solve(input)": m.total } };
  const pop = m.pops[beat.i]!;
  const { name, local } = phaseIn<RefPhase>(REF_PHASES[refKind(pop)], frac);
  switch (name) {
    case "pop":
      return { line: code.pop, vars: { index: pop.index, size: pop.size } };
    case "stale":
    case "check":
      return { line: code.stale, vars: { index: pop.index, "tiles[index]": tileName(pop.stale ? m.final[pop.pos]! : 0).split(" ")[0]! } };
    case "around": {
      const [up, right, down, left] = pop.around!;
      return { line: code.around, vars: { index: pop.index, up: tileName(up).split(" ")[0]!, right: tileName(right).split(" ")[0]!, down: tileName(down).split(" ")[0]!, left: tileName(left).split(" ")[0]! } };
    }
    case "masks":
      return { line: code.masks, vars: { known: maskName(pop.known!), linked: maskName(pop.linked!), blocked: maskName(pop.blocked!) } };
    case "rule":
      return pop.rule === "linked"
        ? { line: code.linked, vars: { linked: maskName(pop.linked!) } }
        : pop.rule === "blocked"
          ? { line: code.blocked, vars: { blocked: maskName(pop.blocked!) } }
          : { line: code.unknown, vars: { linked: maskName(pop.linked!), blocked: maskName(pop.blocked!) } };
    case "skip":
      return { line: code.skip, vars: { shape: "UNKNOWN" } };
    case "set":
      return { line: code.set, vars: { index: pop.index, shape: maskName(pop.shape!) } };
    case "push": {
      const pushed = pop.pushed!;
      const j = Math.min(pushed.length - 1, Math.floor(local * pushed.length));
      const p = pushed[j];
      return p ? { line: code.push, vars: { index: pop.index, offset: p.index - pop.index, size: p.size } } : { line: code.push, vars: { index: pop.index, size: pop.size } };
    }
  }
}

// --- sound and chapters ---------------------------------------------------------------------------------

/** A dearer shape rings higher: | 2, - 3, F 5, 7 7, L 11, J 13. */
const pitchOf = (sides: number) => scaleStep(2 + [2, 3, 5, 7, 11, 13].indexOf(BASE_TIME[sides] ?? 2));

function soundCues(scene: Scene): SoundCue[] {
  const { schedule, model } = scene;
  const cues: SoundCue[] = [];
  const many = (model.kind === "arnau" ? model.calls.length : model.pops.length) > 500;
  let ticks = 0;
  for (const beat of schedule.beats) {
    switch (beat.kind) {
      case "parse":
        cues.push({ at: beat.start, sound: "tick", gain: 0.3, pitch: scaleStep(0) });
        break;
      case "init":
        cues.push({ at: beat.start, sound: "whoosh", gain: 0.2, duration: beat.dur * 0.9 });
        break;
      case "call": {
        const call = (model as ArnauModel).calls[beat.i]!;
        const kind = arnauKind(call);
        if (kind === "settle") {
          const at = beat.start + beat.dur * (beat.detail ? 0.82 : 0.5);
          cues.push({ at, sound: "coin", gain: 0.35, pitch: pitchOf(sidesOfArnau(call.bits!)) });
        } else if (kind === "look") {
          if (!many || ticks++ % 4 === 0) cues.push({ at: beat.start + beat.dur * 0.2, sound: "pop", gain: 0.15, pitch: scaleStep(call.depth % 5) });
        } else if (!many || ticks++ % 6 === 0) {
          cues.push({ at: beat.start + beat.dur * 0.3, sound: "tick", gain: 0.1, pitch: scaleStep(-1) });
        }
        break;
      }
      case "pop": {
        const pop = (model as ReferenceModel).pops[beat.i]!;
        const kind = refKind(pop);
        if (kind === "settle") {
          cues.push({ at: beat.start + beat.dur * (beat.detail ? 0.66 : 0.5), sound: "coin", gain: 0.35, pitch: pitchOf(pop.shape!) });
        } else if (kind === "look") {
          if (!many || ticks++ % 4 === 0) cues.push({ at: beat.start + beat.dur * 0.2, sound: "pop", gain: 0.15, pitch: scaleStep(1) });
        } else if (!many || ticks++ % 6 === 0) {
          cues.push({ at: beat.start + beat.dur * 0.3, sound: "tick", gain: 0.1, pitch: scaleStep(-1) });
        }
        break;
      }
      case "sum":
        cues.push({ at: beat.start, sound: "riser", gain: 0.2, duration: beat.dur });
        break;
      default:
        break;
    }
  }
  cues.push({ at: schedule.answerAt, sound: "boom" });
  cues.push({ at: schedule.answerAt, sound: "jackpot", gain: 0.9 });
  return cues.sort((a, b) => a.at - b.at);
}

function chapters(schedule: Schedule): Chapter[] {
  return schedule.beats.filter((b) => b.chapter).map((b) => ({ label: b.chapter!, start: b.start }));
}

// --- entry point -------------------------------------------------------------------------------------------

function inputLabel(text: string): string {
  const lines = text.split("\n");
  return `${lines.length}×${lines[0]?.length ?? 0} board`;
}

const SAMPLES: Record<string, string> = { small: sample1, tiny: sample2, larger: sample3 };

export default defineVisualization({
  parts: [1],
  options: [
    {
      id: "version",
      label: "Input",
      choices: [
        { value: "small", label: `Sample · ${inputLabel(sample1)}` },
        { value: "tiny", label: `Sample 2 · ${inputLabel(sample2)}` },
        { value: "larger", label: `Sample 3 · ${inputLabel(sample3)}` },
        { value: "full", label: (input) => `${input.name} · ${inputLabel(input.text)}`, needsInput: true },
      ],
    },
  ],

  run({ canvas, ctx, width, height, input, variant, options, play, status, onResize, onThemeChange }) {
    const detail = options.version !== "full";
    const text = detail ? (SAMPLES[options.version ?? "small"] ?? sample1) : input;
    if (!/^[.#|\-FJL7]+(\n[.#|\-FJL7]+)*$/.test(text)) {
      status("This input isn't a board of . # | - F 7 L J");
      return;
    }
    // No main file for this day: the page without a solution picked plays Arnau's, the first one listed.
    const model = solve(text, variant ?? "");
    const sched = schedule(model, detail);
    const scene: Scene = {
      ctx,
      theme: readTheme(canvas),
      width,
      height,
      model,
      schedule: sched,
      read: initialSides(model.board),
      tallies: tallies(model),
      status,
      ...frameOf(width, height),
    };
    onResize((s) => Object.assign(scene, { width: s.width, height: s.height }, frameOf(s.width, s.height)));
    onThemeChange(() => (scene.theme = readTheme(canvas)));
    const draw = (t: number) => {
      ctx.clearRect(0, 0, scene.width, scene.height);
      if (model.kind === "arnau") drawArnau(scene, t, model);
      else drawReference(scene, t, model);
    };
    const trace = (t: number): Trace => (model.kind === "arnau" ? traceArnau(scene, t, model) : traceReference(scene, t, model));
    play({ duration: sched.duration, draw, autoSpeed: autoSpeedOf(sched), chapters: chapters(sched), trace, cues: soundCues(scene) });
  },
});
