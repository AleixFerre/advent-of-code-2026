/**
 * Day 8, replayed as each file runs it.
 *
 * Part 1 lays the string out as a staircase: the seed on the top row, then
 * block N (the N letters step N appends) on row N, so the rows grow by one
 * letter each and the password is a window on the last rows.
 *
 * - Aleix's part 1 and Joel's build the staircase row by row: the slice the
 *   step copies lights up (letters N..2N-1, wherever they sit), a thread runs
 *   from each letter to its reversed place, and the new row fills. Aleix's
 *   `slice`, `split`, `toReversed`, `join` and `final +=`; Joel's
 *   `endIndex <= sb.length()` check (always true: the fallback `else` never
 *   runs), `substring`, `reverse` and `append`. Aleix stops at `finalLength`
 *   (`start + length`), one letter past the password; Joel at
 *   `requiredLength` (`passwordStart + passwordLength - 1`).
 * - Arnau's part 1 and the reference never build it: the staircase stays an
 *   empty outline, and each password letter is followed up the rows, jump by
 *   jump, to the seed. Arnau's `findOriginalLeter` with its float
 *   `aproxLeterPos`, `truncAprox` and `reminder`; the reference's `sourceOf`
 *   with its `Math.sqrt` guess, the two correcting loops and `offsetInBlock`.
 *
 * Part 2 can't draw a string of 1e14 letters, so it plots positions on a log
 * scale (bottom: the seed; top: 1e14), one column per password letter: each
 * column drops from the start to the seed in a few jumps, the decades falling
 * roughly by half each time. Aleix's `letraEn` climbs from block 1 to the
 * block of `p` with `k++` before every jump (the bar and the counter); Arnau's
 * and the reference's land on the block straight from a square root.
 *
 * On the sample every step and jump gets its own beat; on a random input the
 * first ones do and the rest are swept, while the auto speed takes over.
 * Drawn from the timeline position alone. Blueprint style.
 *
 * Sounds: a pop per step, a tick per jump, a riser while Aleix's `k++` climbs,
 * a coin per letter found, and a bass drop and a jackpot on the answer.
 */
import type { Part } from "../../domain/day";
import { scaleStep, type SoundCue } from "../../domain/sound";
import { defineVisualization, type Chapter, type Trace } from "../../domain/visualization";
import {
  chainPositions,
  fin,
  PUZZLE_SHIFT,
  solve,
  triangle,
  type AleixHop,
  type ArnauHop,
  type BuildModel,
  type Chain,
  type ChainModel,
  type Day8Model,
  type Hop,
  type ReferenceHop,
} from "./model";
import sample from "./sample.txt?raw";

const PAD = 16;
const HUD_Y = 20;
const TOP = 40;

const INTRO = 0.6;
const OUTRO = 2.6;
/** Real seconds the run takes to slow down by a factor of e before the answer. */
const BRAKE = 1 / Math.log(256);

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const ease = (p: number) => (p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2);
const fmt = (n: number) => n.toLocaleString("en-US");
const q = (s: string) => `"${s}"`;
const chars = (s: string, max = 12) => `[${[...s].slice(0, max).join(",")}${s.length > max ? ",…" : ""}]`;
const short = (s: string, max = 14) => (s.length > max ? `${s.slice(0, max - 1)}…` : s);

// --- the code lines the trace points at ---------------------------------------------

const ARNAU = {
  parse: 'const sequence = input[0].split(" ")[1];',
  loop: "for(let i = start; i<(length+start); i++){",
  call: "solution += sequence[findOriginalLeter(i,sequence.length)];",
  base: "if(n<=originalSequenceLength) return n-1;",
  aprox: "const aproxLeterPos = inverseTriangularNumber(n-originalSequenceLength-1)",
  inverse: "return ((Math.sqrt(n*8+1)-1)/2);",
  trunc: "const truncAprox = Math.trunc(aproxLeterPos)",
  reminder: "const reminder = Math.trunc((aproxLeterPos-truncAprox)*(aproxLeterPos+1))-1;",
  leterPos: "const leterPos = (truncAprox*2)-reminder;",
  recurse: "return findOriginalLeter(leterPos,originalSequenceLength);",
  end: "console.log(solution);",
} as const;

const REFERENCE = {
  parse: "const { seed, start, length } = parse(input);",
  each: "return Array.from({ length }, (_, i) => letterAt(seed, firstPosition + i)).join('');",
  loop: "while (position >= seed.length) position = sourceOf(position - seed.length);",
  guess: "let previous = Math.floor((Math.sqrt(8 * appended + 1) - 1) / 2);",
  down: "while (triangle(previous) > appended) previous--;",
  up: "while (triangle(previous + 1) <= appended) previous++;",
  offset: "const offsetInBlock = appended - triangle(step - 1);",
  source: "return 2 * step - 2 - offsetInBlock;",
  letter: "return seed.charAt(position);",
  end: "console.log(solve(input));",
} as const;

/** The lines of each file the trace highlights, each found exactly once in it. By `part:variant`. */
export const CODE = {
  "1:": {
    parse: ".map(l => l.split(': ')[1]);",
    target: "const finalLength = start + length;",
    loop: "while (final.length < finalLength) {",
    slice: ".slice(i - 1, i + i - 1)",
    split: ".split('')",
    reverse: ".toReversed()",
    join: ".join('');",
    append: "final += appended;",
    inc: "i++;",
    end: "console.log(final.slice(start - 1, start + length - 1));",
  },
  "1:joel": {
    parse: "String resultPassword = findPasswordFromSeed(seed, passwordStart, passwordLength);",
    builder: "StringBuilder sb = new StringBuilder(seed);",
    target: "int requiredLength = passwordStart + passwordLength - 1;",
    loop: "while (sb.length() < requiredLength) {",
    indices: "int endIndex = startIndex + step;",
    check: "if (endIndex <= sb.length()) {",
    substring: "String segment = sb.substring(startIndex, endIndex);",
    reverse: "StringBuilder reversedSegment = new StringBuilder(segment).reverse();",
    append: "sb.append(reversedSegment);",
    fallback: "String segment = sb.substring(startIndex);",
    fallbackAppend: "sb.append(new StringBuilder(segment).reverse());",
    inc: "step++;",
    window: "return sb.substring(passwordStart - 1, passwordStart - 1 + passwordLength);",
    end: 'System.out.println("Extracted Password: " + resultPassword);',
  },
  "1:arnau": { ...ARNAU, start: 'const start = Number(input[1].split(" ")[2]);' },
  "2:arnau": { ...ARNAU, start: 'const start = Number(input[1].split(" ")[2])+100000000000000;' },
  "1:reference": { ...REFERENCE, read: "return readPassword(seed, start - 1, length);" },
  "2:reference": { ...REFERENCE, read: "return readPassword(seed, start + START_SHIFT - 1, length);" },
  "2:": {
    parse: ".map(l => l.split(': ')[1]);",
    start: "const start = Number(lines[1]) + 100000000000000;",
    loop: "for (let p = start; p < start + length; p++) {",
    call: "password += letraEn(p, n, seed);",
    while: "while (p > n) {",
    k: "let k = 1;",
    search: "while (fin(k, n) < p) k++;",
    fin: "return n + (k * (k + 1)) / 2;",
    j: "const j = p - fin(k - 1, n);",
    q: "const q = 2 * k - j;",
    hop: "p = q;",
    letter: "return seed[p - 1];",
    end: "console.log(password);",
  },
} as const;

// --- the schedule -----------------------------------------------------------------------

type Kind = "intro" | "parse" | "step" | "window" | "hop" | "land" | "letter" | "answer";

interface Beat {
  kind: Kind;
  start: number;
  dur: number;
  /** Shown phase by phase (sample, first ones) or swept in one go. */
  detail: boolean;
  /** The step or the chain (password letter). */
  i: number;
  /** The hop inside the chain. */
  j: number;
  speed: number;
  chapter?: string;
  /** Aleix's part 2: the share of a hop beat spent in `while (fin(k, n) < p) k++`. */
  climb?: number;
}

interface Schedule {
  beats: Beat[];
  starts: Float64Array;
  answerAt: number;
  duration: number;
}

class Builder {
  beats: Beat[] = [];
  t = 0;
  n = 0;
  add(kind: Kind, dur: number, opts: { detail?: boolean; i?: number; j?: number; chapter?: string; speed?: number; climb?: number } = {}) {
    const detail = opts.detail ?? true;
    const k = this.n++;
    const speed = opts.speed ?? (detail ? Math.min(5, 1 + (k / 12) ** 2) : Math.min(48, 2 + (k / 8) ** 2));
    this.beats.push({ kind, start: this.t, dur, detail, i: opts.i ?? -1, j: opts.j ?? -1, speed, chapter: opts.chapter, climb: opts.climb });
    this.t += dur;
  }
  done(): Schedule {
    const answerAt = this.t;
    this.add("answer", OUTRO, { chapter: "Answer", speed: 1 });
    return { beats: this.beats, starts: Float64Array.from(this.beats.map((b) => b.start)), answerAt, duration: this.t };
  }
}

function scheduleBuild(m: BuildModel): Schedule {
  const b = new Builder();
  b.add("intro", INTRO, { chapter: "Read", speed: 1 });
  b.add("parse", 1.4, { speed: 1 });
  const all = m.steps.length <= 14;
  m.steps.forEach((_, k) => {
    const detail = all || k < 3;
    const chapter = k === 0 ? "Steps" : !all && k === 3 ? "Sweep" : undefined;
    b.add("step", detail ? 2.6 : 0.6, { i: k, detail, chapter });
  });
  b.add("window", 2.2, { chapter: "Password", speed: 1 });
  return b.done();
}

/** Seconds of Aleix's climb for a block `k`: longer the further up it goes. */
const climbTime = (k: number) => 0.3 + 0.36 * Math.log10(Math.max(1, k));

function scheduleChain(m: ChainModel): Schedule {
  const b = new Builder();
  b.add("intro", INTRO, { chapter: "Read", speed: 1 });
  b.add("parse", 1.4, { speed: 1 });
  const all = m.chains.length <= 8;
  m.chains.forEach((c, i) => {
    const detail = all || i < 2;
    const chapter = i < 2 ? `Letter ${i + 1}` : i === 2 ? (all ? `Letters 3–${m.chains.length}` : "Sweep") : undefined;
    if (detail) {
      c.hops.forEach((h, j) => {
        const climb = h.kind === "aleix" ? climbTime(h.k) : 0;
        b.add("hop", 1.5 + climb, { i, j, chapter: j === 0 ? chapter : undefined, climb: climb / (1.5 + climb) });
      });
      b.add("land", 1, { i, chapter: c.hops.length === 0 ? chapter : undefined });
    } else {
      const climbs = c.hops.reduce((s, h) => s + (h.kind === "aleix" ? climbTime(h.k) * 0.35 : 0), 0);
      b.add("letter", 0.5 + 0.12 * c.hops.length + climbs, { i, detail: false, chapter });
    }
  });
  return b.done();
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
    return Math.min(beat.speed, 1 + Math.max(0, s.answerAt - t) / BRAKE);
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
}

function frameOf(width: number, height: number): Frame {
  if (width < 640) {
    const sideH = 200;
    return { plane: { x: PAD, y: TOP, w: width - 2 * PAD, h: height - TOP - sideH - 2 * PAD }, side: { x: PAD, y: height - PAD - sideH, w: width - 2 * PAD, h: sideH } };
  }
  const sideW = clamp(width * 0.4, 250, 380);
  return { plane: { x: PAD, y: TOP, w: width - sideW - 3 * PAD, h: height - TOP - PAD }, side: { x: width - PAD - sideW, y: TOP, w: sideW, h: height - TOP - PAD } };
}

interface Scene extends Frame {
  ctx: CanvasRenderingContext2D;
  theme: Theme;
  width: number;
  height: number;
  part: Part;
  model: Day8Model;
  schedule: Schedule;
  /** Each seed letter's rank, for the shades of letters too small to write. */
  rank: Map<string, number>;
  status(text: string): void;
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
    private x = scene.side.x + 12,
  ) {
    this.y = scene.side.y + 18;
  }
  line(text: string, color = this.scene.theme.text, size = 11, bold = false) {
    const { ctx, theme, side } = this.scene;
    if (this.y > side.y + side.h - 8) return;
    ctx.font = `${bold ? "700 " : ""}${size}px ${theme.font}`;
    ctx.fillStyle = color;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    let shown = text;
    const max = side.w - 24;
    while (shown.length > 4 && ctx.measureText(shown).width > max) shown = shown.slice(0, -2);
    if (shown !== text) shown = `${shown.slice(0, -1)}…`;
    ctx.fillText(shown, this.x, this.y);
    this.y += size + 7;
  }
  gap(h = 6) {
    this.y += h;
  }
}

function drawSidePanel(scene: Scene, title: string) {
  const { ctx, theme, side } = scene;
  ctx.fillStyle = theme.surface;
  ctx.strokeStyle = theme.border;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(side.x, side.y, side.w, side.h, 8);
  ctx.fill();
  ctx.stroke();
  const rows = new Rows(scene);
  rows.line(title, theme.muted, 10);
  rows.gap(2);
  return rows;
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

/** The printed answer in a pill: at the plane's foot, or at `at` (a share of its height). */
function drawAnswer(scene: Scene, t: number, text: string, at = 1) {
  const { ctx, theme, plane } = scene;
  const from = scene.schedule.answerAt;
  if (t < from) return;
  const p = ease(clamp((t - from) / 0.6, 0, 1));
  ctx.font = `700 17px ${theme.font}`;
  const w = Math.min(plane.w - 20, Math.max(220, ctx.measureText(text).width + 40));
  const h = 46;
  const x = plane.x + (plane.w - w) / 2;
  const y = at >= 1 ? plane.y + plane.h - h - 6 : plane.y + plane.h * at - h / 2;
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

function arrowHead(ctx: CanvasRenderingContext2D, x: number, y: number, angle: number, size: number) {
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x - size * Math.cos(angle - 0.45), y - size * Math.sin(angle - 0.45));
  ctx.lineTo(x - size * Math.cos(angle + 0.45), y - size * Math.sin(angle + 0.45));
  ctx.closePath();
  ctx.fill();
}

// --- the staircase (part 1) ------------------------------------------------------------------------

interface Stair {
  n: number;
  /** Rows of blocks under the seed. */
  rows: number;
  cell: number;
  /** Cell width and height: taller than wide when the rows have room. */
  cw: number;
  ch: number;
  x0: number;
  y0: number;
}

const rowStart = (r: number, n: number) => (r === 0 ? 1 : n + triangle(r - 1) + 1);
const rowLength = (r: number, n: number) => (r === 0 ? n : r);

function stairOf(scene: Scene, rows: number): Stair {
  const { plane } = scene;
  const n = scene.model.puzzle.seed.length;
  const labelW = 58;
  const cols = Math.max(n, rows);
  const w = plane.w - labelW - 4;
  const h = plane.h - 64;
  const cw = Math.max(2, Math.min(w / cols, h / (rows + 1), 42));
  const ch = Math.max(2, Math.min(h / (rows + 1), cw * 1.6, 42));
  const cell = Math.min(cw, ch);
  const x0 = plane.x + labelW + Math.max(0, (w - cols * cw) / 2);
  const y0 = plane.y + 8;
  return { n, rows, cell, cw, ch, x0, y0 };
}

/** Top-left corner of a 1-based position's cell. */
function cellXY(st: Stair, pos: number): [number, number] {
  let r = 0;
  if (pos > st.n) {
    const m = pos - st.n - 1;
    let k = Math.floor((Math.sqrt(8 * m + 1) - 1) / 2);
    while (triangle(k) > m) k--;
    while (triangle(k + 1) <= m) k++;
    r = k + 1;
  }
  const col = pos - rowStart(r, st.n);
  return [st.x0 + col * st.cw, st.y0 + r * st.ch];
}

function cellCenter(st: Stair, pos: number): [number, number] {
  const [x, y] = cellXY(st, pos);
  return [x + st.cw / 2, y + st.ch / 2];
}

/** The outline of every cell, rows 0..st.rows, and the row labels. */
function drawStairFrame(scene: Scene, st: Stair, rowLabel: (r: number) => string) {
  const { ctx, theme } = scene;
  ctx.strokeStyle = theme.border;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let r = 0; r <= st.rows; r++) {
    const len = rowLength(r, st.n);
    const y = st.y0 + r * st.ch;
    for (let c = 0; c < len; c++) ctx.rect(st.x0 + c * st.cw + 0.5, y + 0.5, st.cw - 1, st.ch - 1);
  }
  ctx.stroke();
  const every = st.ch >= 13 ? 1 : st.ch >= 7 ? 5 : 10;
  ctx.font = `${Math.round(clamp(st.cell * 0.55, 8, 11))}px ${theme.font}`;
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  for (let r = 0; r <= st.rows; r++) {
    if (r !== 0 && r % every !== 0) continue;
    ctx.fillStyle = r === 0 ? theme.text : theme.muted;
    ctx.fillText(rowLabel(r), st.x0 - 6, st.y0 + (r + 0.5) * st.ch);
  }
}

/** A letter in its cell: written when the cell is big enough, a shade otherwise. */
function drawLetter(scene: Scene, st: Stair, pos: number, letter: string, color: string, fill?: string) {
  const { ctx, theme } = scene;
  const [x, y] = cellXY(st, pos);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fillRect(x + 1, y + 1, st.cw - 2, st.ch - 2);
  }
  if (st.cell >= 10) {
    ctx.fillStyle = color;
    ctx.font = `${Math.round(st.cell * 0.56)}px ${theme.font}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(letter, x + st.cw / 2, y + st.ch / 2 + 0.5);
  } else {
    const rank = scene.rank.get(letter) ?? 0;
    ctx.globalAlpha = 0.15 + 0.7 * (rank / Math.max(1, scene.rank.size - 1));
    ctx.fillStyle = color === theme.text ? theme.text : color;
    ctx.fillRect(x + 1, y + 1, st.cw - 2, st.ch - 2);
    ctx.globalAlpha = 1;
  }
}

function outlineCells(scene: Scene, st: Stair, from: number, to: number, color: string, width = 1.5, fill?: string) {
  const { ctx } = scene;
  ctx.lineWidth = width;
  ctx.strokeStyle = color;
  for (let p = from; p <= to; p++) {
    const [x, y] = cellXY(st, p);
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fillRect(x + 1, y + 1, st.cw - 2, st.ch - 2);
    }
    ctx.strokeRect(x + 1, y + 1, st.cw - 2, st.ch - 2);
  }
}

/** The password window (1-based `start` .. `start + length - 1`), under the staircase. */
function drawWindowBracket(scene: Scene, st: Stair, start: number, length: number, color: string, label: string) {
  const { ctx } = scene;
  outlineCells(scene, st, start, start + length - 1, color, 1.5);
  const [x, y] = cellXY(st, start + length - 1);
  drawLabel(scene, label, x + st.cw + 6, y + st.ch / 2, "left", color, 10);
  void ctx;
}

// --- part 1: building the string (Aleix, Joel) -------------------------------------------------------

/** Letters of the string at time t, and how far the current step has got. */
function builtAt(m: BuildModel, beat: Beat, frac: number): number {
  if (beat.kind === "intro" || beat.kind === "parse") return m.puzzle.seed.length;
  if (beat.kind !== "step") return m.final.length;
  const s = m.steps[beat.i]!;
  const fillFrom = beat.detail ? 0.7 : 0.15;
  const fillTo = beat.detail ? 0.97 : 1;
  const k = Math.floor(clamp((frac - fillFrom) / (fillTo - fillFrom), 0, 1) * s.segment.length + (frac >= fillTo ? 0 : 0));
  return s.before + k;
}

function drawBuild(scene: Scene, t: number, m: BuildModel) {
  const { theme, ctx } = scene;
  const joel = m.file === "joel";
  const st = stairOf(scene, Math.max(1, m.steps.length));
  const { beat, frac } = beatAt(scene.schedule, t);
  const built = builtAt(m, beat, frac);
  const done = t >= scene.schedule.answerAt;
  const { seed, start, length } = m.puzzle;

  drawStairFrame(scene, st, (r) => (r === 0 ? "seed" : joel ? `step ${r}` : `i=${r}`));
  for (let p = 1; p <= built; p++) drawLetter(scene, st, p, m.final[p - 1]!, theme.text);

  // The loop's target: the letter the string has to reach.
  if (beat.kind !== "intro" && m.target >= 1) {
    const tp = Math.min(m.target, triangle(st.rows) + st.n);
    const [x, y] = cellXY(st, tp);
    ctx.strokeStyle = theme.muted;
    ctx.setLineDash([3, 3]);
    ctx.lineWidth = 1;
    ctx.strokeRect(x - 1.5, y - 1.5, st.cw + 3, st.ch + 3);
    ctx.setLineDash([]);
    if (beat.kind === "parse" || (beat.kind === "step" && beat.i >= m.steps.length - 2) || beat.kind === "window" || done) {
      drawLabel(scene, `${joel ? "requiredLength" : "finalLength"} = ${m.target}`, x + st.cw, y + st.ch + 12, "right", theme.muted, 10);
    }
  }

  if (beat.kind === "step") {
    const s = m.steps[beat.i]!;
    const len = s.segment.length;
    const phase = beat.detail ? frac : 1;
    const showSource = !beat.detail || frac >= (joel ? 0.38 : 0.15);
    const showThreads = beat.detail && st.cell >= 6 && frac >= 0.45 && frac < 0.99;
    if (showSource) outlineCells(scene, st, s.from + 1, s.from + len, theme.accent, 1.8, theme.inkTint);
    // The source letters again on top of the tint.
    if (showSource) for (let p = s.from + 1; p <= s.from + len; p++) drawLetter(scene, st, p, m.final[p - 1]!, theme.accent);
    outlineCells(scene, st, s.before + 1, s.before + len, theme.accent, 1.2);
    for (let p = s.before + 1; p <= built; p++) drawLetter(scene, st, p, m.final[p - 1]!, theme.accent);
    if (showThreads) {
      ctx.strokeStyle = theme.accent;
      ctx.globalAlpha = 0.45;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let c = 0; c < len; c++) {
        const [ax, ay] = cellCenter(st, s.from + 1 + c);
        const [bx, by] = cellCenter(st, s.before + len - c);
        ctx.moveTo(ax, ay + st.ch * 0.3);
        ctx.bezierCurveTo(ax, ay + st.ch * 2, bx, by - st.ch * 2, bx, by - st.ch * 0.3);
      }
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    if (beat.detail && showSource) {
      // Right of the slice's last letter, where the row has no cells.
      const [x, y] = cellXY(st, s.from + len);
      const tag = joel ? `sb.substring(${s.from}, ${s.to})` : `final.slice(${s.from}, ${s.to})`;
      drawLabel(scene, tag, x + st.cw + 6, y + st.ch / 2, "left", theme.accent, 10);
    }
    void phase;
  }

  if (beat.kind === "window" || done) {
    const p = beat.kind === "window" ? ease(clamp(frac / 0.4, 0, 1)) : 1;
    ctx.globalAlpha = p;
    outlineCells(scene, st, start, start + length - 1, theme.accent, 2, theme.inkTint);
    for (let i = start; i < start + length; i++) drawLetter(scene, st, i, m.final[i - 1] ?? "", theme.accent);
    ctx.globalAlpha = 1;
  } else if (beat.kind !== "intro") {
    drawWindowBracket(scene, st, start, length, theme.inkSoft, "");
  }

  // Side panel.
  const name = joel ? "sb" : "final";
  const lengthOf = joel ? "sb.length()" : "final.length";
  const targetName = joel ? "requiredLength" : "finalLength";
  const rows = drawSidePanel(scene, joel ? "sb: StringBuilder" : "final: string");
  if (beat.kind === "intro") {
    rows.line(`Seed: ${seed}`, theme.text);
  } else {
    rows.line(`${joel ? "seed" : "seed"} = ${q(seed)}`, theme.text, 11);
    rows.line(`${joel ? "passwordStart" : "start"} = ${start}`, theme.text, 11);
    rows.line(`${joel ? "passwordLength" : "length"} = ${length}`, theme.text, 11);
    rows.line(`${targetName} = ${joel ? `${start} + ${length} - 1` : `${start} + ${length}`} = ${m.target}`, theme.muted, 10);
    rows.gap();
    if (beat.kind === "step") {
      const s = m.steps[beat.i]!;
      const len = s.segment.length;
      const reversed = [...s.segment].reverse().join("");
      rows.line(`${lengthOf} = ${fmt(built)} < ${targetName} ${fmt(m.target)}`, theme.text, 11, true);
      if (joel) {
        rows.line(`step = ${s.i} · startIndex = ${s.from} · endIndex = ${s.to}`, theme.text, 11);
        if (!beat.detail || frac >= 0.25) rows.line(`endIndex <= sb.length(): ${s.to} <= ${s.before} ${s.fallback ? "✗ → else" : "✓"}`, s.fallback ? theme.accent : theme.text, 11);
        if (!beat.detail || frac >= 0.38) rows.line(`segment = ${q(short(s.segment))}`, theme.accent, 11);
        if (!beat.detail || frac >= 0.55) rows.line(`.reverse() → ${q(short(reversed))}`, theme.accent, 11);
        if (!beat.detail || frac >= 0.7) rows.line(`sb.append(reversedSegment) → ${fmt(s.before + len)}`, theme.text, 11);
      } else {
        rows.line(`i = ${s.i}`, theme.text, 11);
        if (!beat.detail || frac >= 0.15) rows.line(`.slice(${s.from}, ${s.to}) = ${q(short(s.segment))}`, theme.accent, 11);
        if (beat.detail && frac >= 0.35) rows.line(`.split('') = ${chars(s.segment)}`, theme.text, 11);
        if (beat.detail && frac >= 0.45) rows.line(`.toReversed() = ${chars(reversed)}`, theme.text, 11);
        if (!beat.detail || frac >= 0.55) rows.line(`appended = ${q(short(reversed))}`, theme.accent, 11);
        if (!beat.detail || frac >= 0.7) rows.line(`final += appended → ${fmt(s.before + len)}`, theme.text, 11);
      }
      rows.gap();
      rows.line(`steps so far: ${beat.i + 1} of ${m.steps.length}`, theme.muted, 10);
      if (joel) rows.line(`else (fallback) ran: ${m.steps.slice(0, beat.i + 1).filter((x) => x.fallback).length} times`, theme.muted, 10);
    } else if (beat.kind === "window" || done) {
      rows.line(`${lengthOf} = ${fmt(m.final.length)} ≥ ${targetName} ${fmt(m.target)}`, theme.text, 12, true);
      rows.line(`${m.steps.length} steps; loop ends`, theme.muted, 10);
      if (joel) rows.line(`else (fallback) ran: ${m.steps.filter((x) => x.fallback).length} times`, theme.muted, 10);
      rows.gap();
      rows.line(joel ? `sb.substring(${start - 1}, ${start - 1 + length})` : `final.slice(${start - 1}, ${start + length - 1})`, theme.text, 11);
      rows.line(`= ${q(m.answer)}`, theme.accent, 13, true);
    } else {
      rows.line(`${lengthOf} = ${seed.length}`, theme.text, 12, true);
    }
  }
  void name;

  drawHud(scene, [`SEED ${seed}`, `START ${start}`, `LENGTH ${length}`, joel ? "STRINGBUILDER" : "STRING", `${m.steps.length} STEPS`]);
  drawAnswer(scene, t, m.printed);
  const where = beat.kind === "step" ? `${joel ? "step" : "i"} ${m.steps[beat.i]!.i} · ${lengthOf} ${fmt(built)} / ${targetName} ${fmt(m.target)}` : beat.kind === "window" ? `password window ${start}..${start + length - 1}` : "reading";
  scene.status(done ? `Answer: ${m.printed}` : where);
}

function traceBuild(scene: Scene, t: number, m: BuildModel): Trace {
  const { beat, frac } = beatAt(scene.schedule, t);
  const { seed, start, length } = m.puzzle;
  if (m.file === "joel") {
    const code = CODE["1:joel"];
    if (beat.kind === "intro") return { line: code.parse, vars: {} };
    if (beat.kind === "parse") return frac < 0.5 ? { line: code.parse, vars: { seed, passwordStart: start, passwordLength: length } } : { line: code.target, vars: { requiredLength: m.target } };
    if (beat.kind === "step") {
      const s = m.steps[beat.i]!;
      const len = s.segment.length;
      const reversed = [...s.segment].reverse().join("");
      const base = { step: s.i, "sb.length()": s.before };
      if (!beat.detail) return { line: s.fallback ? code.fallbackAppend : code.append, vars: { step: s.i, segment: q(short(s.segment)), "sb.length()": s.before + len } };
      if (frac < 0.12) return { line: code.loop, vars: { ...base, requiredLength: m.target } };
      if (frac < 0.25) return { line: code.indices, vars: { step: s.i, startIndex: s.from, endIndex: s.to } };
      if (frac < 0.38) return { line: code.check, vars: { endIndex: s.to, "sb.length()": s.before } };
      if (frac < 0.55) return { line: s.fallback ? code.fallback : code.substring, vars: { startIndex: s.from, endIndex: s.to, segment: q(short(s.segment)) } };
      if (frac < 0.7) return { line: s.fallback ? code.fallbackAppend : code.reverse, vars: { segment: q(short(s.segment)), reversedSegment: q(short(reversed)) } };
      if (frac < 0.97) return { line: s.fallback ? code.fallbackAppend : code.append, vars: { reversedSegment: q(short(reversed)), "sb.length()": s.before + len } };
      return { line: code.inc, vars: { step: s.i + 1 } };
    }
    if (beat.kind === "window") return { line: code.window, vars: { passwordStart: start, passwordLength: length, "sb.length()": m.final.length } };
    return { line: code.end, vars: { resultPassword: q(m.answer) } };
  }
  const code = CODE["1:"];
  if (beat.kind === "intro") return { line: code.parse, vars: {} };
  if (beat.kind === "parse") return frac < 0.5 ? { line: code.parse, vars: { seed, start, length } } : { line: code.target, vars: { finalLength: m.target } };
  if (beat.kind === "step") {
    const s = m.steps[beat.i]!;
    const len = s.segment.length;
    const reversed = [...s.segment].reverse().join("");
    if (!beat.detail) return { line: code.append, vars: { i: s.i, appended: q(short(reversed)), "final.length": s.before + len } };
    if (frac < 0.15) return { line: code.loop, vars: { i: s.i, "final.length": s.before, finalLength: m.target } };
    if (frac < 0.35) return { line: code.slice, vars: { i: s.i, "i - 1": s.from, "i + i - 1": s.to } };
    if (frac < 0.45) return { line: code.split, vars: { i: s.i } };
    if (frac < 0.55) return { line: code.reverse, vars: { i: s.i } };
    if (frac < 0.7) return { line: code.join, vars: { appended: q(short(reversed)) } };
    if (frac < 0.97) return { line: code.append, vars: { appended: q(short(reversed)), "final.length": s.before + len } };
    return { line: code.inc, vars: { i: s.i + 1 } };
  }
  if (beat.kind === "window") return { line: code.end, vars: { start, length, "final.length": m.final.length } };
  return { line: code.end, vars: { output: q(m.answer) } };
}

// --- following positions back: shared timing ----------------------------------------------------------

/** How far a chain has got at time t: hops fully done, and the share of the current one. */
function chainProgress(m: ChainModel, beat: Beat, frac: number): { chain: number; hops: number; hopFrac: number; landed: boolean } {
  if (beat.kind === "intro" || beat.kind === "parse") return { chain: -1, hops: 0, hopFrac: 0, landed: false };
  if (beat.kind === "answer") return { chain: m.chains.length, hops: 0, hopFrac: 0, landed: false };
  if (beat.kind === "hop") return { chain: beat.i, hops: beat.j, hopFrac: frac, landed: false };
  if (beat.kind === "land") return { chain: beat.i, hops: m.chains[beat.i]!.hops.length, hopFrac: 0, landed: frac >= 0.3 };
  // A swept letter: its hops in one go, Aleix's ones weighted by their climb.
  const c = m.chains[beat.i]!;
  const weights = c.hops.map((h) => 1 + (h.kind === "aleix" ? climbTime(h.k) * 3 : 0));
  const total = weights.reduce((a, b) => a + b, 0) + 1;
  let at = frac * total;
  for (let j = 0; j < weights.length; j++) {
    if (at < weights[j]!) return { chain: beat.i, hops: j, hopFrac: at / weights[j]!, landed: false };
    at -= weights[j]!;
  }
  return { chain: beat.i, hops: c.hops.length, hopFrac: 0, landed: at >= 0.3 };
}

/** The hop phases: Aleix climbs first (`climb` share), the others work out the block; then the jump. */
function hopPhases(beat: Beat, h: Hop) {
  const climb = h.kind === "aleix" ? (beat.kind === "hop" ? beat.climb ?? 0.5 : 0.6) : 0;
  const work = h.kind === "aleix" ? climb + 0.12 : 0.45;
  return { climb, work };
}

function solutionSoFar(m: ChainModel, chain: number, landed: boolean): string {
  return m.chains
    .slice(0, chain + (landed ? 1 : 0))
    .map((c) => c.letter)
    .join("");
}

function nameOfFile(m: ChainModel) {
  if (m.file === "arnau") return { pos: "n", sol: "solution", seed: "sequence" };
  if (m.file === "reference") return { pos: "position", sol: "password", seed: "seed" };
  return { pos: "p", sol: "password", seed: "seed" };
}

/** Aleix's `k++` count up to a point: the finished hops plus the climbed share of the current one. */
function incrementsSoFar(m: ChainModel, chain: number, hops: number, current: number): number {
  let total = 0;
  for (let c = 0; c < Math.min(chain, m.chains.length); c++) for (const h of m.chains[c]!.hops) total += (h as AleixHop).k - 1;
  const ch = m.chains[chain];
  if (ch) for (let j = 0; j < hops && j < ch.hops.length; j++) total += (ch.hops[j] as AleixHop).k - 1;
  return total + current;
}

/** Hop details for the side panel, as the file's own statements, shown as the trace reaches them. */
function hopLines(h: Hop, n: number, f: number, climb: number): string[] {
  const upTo = (lines: string[], at: number[]) => lines.filter((_, i) => f >= at[i]!);
  if (h.kind === "arnau") {
    return upTo(
      [
        `n = ${h.n} > ${n}`,
        `inverseTriangularNumber(${h.arg})`,
        `aproxLeterPos = ${h.aproxLeterPos}`,
        `truncAprox = ${h.truncAprox}`,
        `(aproxLeterPos-truncAprox)*(aproxLeterPos+1)`,
        `  = ${(h.aproxLeterPos - h.truncAprox) * (h.aproxLeterPos + 1)}`,
        `reminder = ${h.reminder}`,
        `leterPos = ${h.truncAprox}*2-${h.reminder} = ${h.leterPos}`,
      ],
      [0, 0.12, 0.25, 0.35, 0.45, 0.45, 0.45, 0.6],
    );
  }
  if (h.kind === "reference") {
    return upTo(
      [
        `position = ${h.position} ≥ ${n}`,
        `appended = ${h.appended}`,
        `Math.sqrt guess: previous = ${h.guess}`,
        `previous-- ×${h.down} · previous++ ×${h.up}`,
        `step = ${h.step}`,
        `offsetInBlock = ${h.offsetInBlock}`,
        `source = 2 * step - 2 - offsetInBlock`,
        `  = ${h.source}`,
      ],
      [0, 0.12, 0.12, 0.3, 0.45, 0.45, 0.6, 0.6],
    );
  }
  const climbing = f < climb;
  const k = climbing ? 1 + Math.floor((h.k - 1) * clamp(f / climb, 0, 1)) : h.k;
  return upTo(
    [
      `p = ${h.p} > ${n}`,
      climbing ? `while (fin(k, n) < p) k++ → k = ${fmt(k)}` : `k++ ×${fmt(h.k - 1)} → k = ${h.k}`,
      `fin(k - 1, n) = ${h.finPrev}`,
      `j = p - fin(k - 1, n) = ${h.j}`,
      `q = 2 * ${h.k} - ${h.j} = ${h.q}`,
    ],
    [0, 0, climb, climb, climb + 0.35 * (1 - climb)],
  );
}

function drawChainPanel(scene: Scene, m: ChainModel, beat: Beat, frac: number, prog: ReturnType<typeof chainProgress>, done: boolean) {
  const { theme } = scene;
  const names = nameOfFile(m);
  const { seed, start, length } = m.puzzle;
  const n = seed.length;
  const title = m.file === "arnau" ? "findOriginalLeter(n, originalSequenceLength)" : m.file === "reference" ? "letterAt(seed, position)" : "letraEn(p, n, seed)";
  const rows = drawSidePanel(scene, title);
  if (beat.kind === "intro") return;
  const startName = m.file === "reference" ? (m.part === 2 ? "start + START_SHIFT - 1" : "start - 1") : "start";
  const first = m.chains[0]?.from ?? 0;
  rows.line(`${names.seed} = ${q(seed)} · length = ${length}`, theme.text, 11);
  rows.line(`${startName} =`, theme.text, 11);
  rows.line(`  ${first}`, m.part === 2 ? theme.accent : theme.text, 11, m.part === 2);
  if (m.part === 2) rows.line(`(${start} + 100000000000000${m.file === "reference" ? " - 1" : ""})`, theme.muted, 10);
  rows.gap();
  if (prog.chain < 0) return;
  const sol = done ? m.answer : solutionSoFar(m, prog.chain, prog.landed);
  rows.line(`${names.sol} = ${q(sol)}`, theme.accent, 12, true);
  if (m.file === "aleix") {
    const c = m.chains[prog.chain];
    const h = c?.hops[prog.hops];
    const climbed = h && h.kind === "aleix" && !done ? Math.floor((h.k - 1) * clamp(prog.hopFrac / hopPhases(beat, h).climb, 0, 1)) : 0;
    rows.line(`k++ so far: ${fmt(incrementsSoFar(m, Math.min(prog.chain, m.chains.length), done ? 0 : prog.hops, climbed))}`, theme.muted, 10);
  }
  rows.gap();
  if (done || prog.chain >= m.chains.length) {
    rows.line(`${m.chains.length} letters · ${m.chains.reduce((s, c) => s + c.hops.length, 0)} jumps`, theme.muted, 10);
    rows.line(`printed: ${m.printed}`, theme.accent, 12, true);
    return;
  }
  const c = m.chains[prog.chain]!;
  const head = m.file === "arnau" ? `i = ${c.from}` : m.file === "reference" ? `i = ${c.index} · position = ${c.from}` : `p = ${c.from}`;
  rows.line(head, theme.text, 11, true);
  // Finished hops, one line each; the current one in full.
  const done1 = c.hops.slice(0, prog.hops);
  const keep = 4;
  if (done1.length > keep) rows.line(`… ${done1.length - keep} jumps`, theme.muted, 10);
  for (const h of done1.slice(-keep)) {
    const from = h.kind === "aleix" ? h.p : h.kind === "arnau" ? h.n : h.position;
    const to = h.kind === "aleix" ? h.q : h.kind === "arnau" ? h.leterPos : h.source;
    rows.line(`${names.pos} ${from} → ${to}`, theme.muted, 10);
  }
  const h = c.hops[prog.hops];
  if (h && beat.kind !== "land") {
    rows.gap(3);
    for (const line of hopLines(h, n, prog.hopFrac, hopPhases(beat, h).climb)) rows.line(line, theme.accent, 11);
  } else {
    rows.gap(3);
    const end = c.end;
    if (m.file === "arnau") rows.line(`n = ${end} <= ${n} → return n-1 = ${c.seedIndex}`, theme.text, 11);
    else if (m.file === "reference") rows.line(`position = ${end} < ${n} → seed.charAt(${end})`, theme.text, 11);
    else rows.line(`p = ${end} <= ${n} → seed[p - 1] = seed[${c.seedIndex}]`, theme.text, 11);
    if (prog.landed) rows.line(`${m.file === "reference" ? `seed.charAt(${c.seedIndex})` : `${names.seed}[${c.seedIndex}]`} = ${q(c.letter)}`, theme.accent, 12, true);
  }
  void frac;
}

function traceChain(scene: Scene, t: number, m: ChainModel): Trace {
  const { beat, frac } = beatAt(scene.schedule, t);
  const prog = chainProgress(m, beat, frac);
  const { seed, start, length } = m.puzzle;
  const n = seed.length;
  const done = t >= scene.schedule.answerAt;
  if (m.file === "arnau") {
    const code = CODE[`${m.part}:arnau`];
    if (beat.kind === "intro") return { line: code.parse, vars: {} };
    if (beat.kind === "parse") return frac < 0.5 ? { line: code.parse, vars: { sequence: seed } } : { line: code.start, vars: { start: start + m.shift, length } };
    if (done) return { line: code.end, vars: { solution: q(m.answer) } };
    const c = m.chains[prog.chain]!;
    const h = c.hops[prog.hops] as ArnauHop | undefined;
    if (!h) return prog.landed ? { line: code.call, vars: { i: c.from, solution: q(solutionSoFar(m, prog.chain, true)) } } : { line: code.base, vars: { n: c.end, originalSequenceLength: n } };
    if (beat.kind === "letter") return { line: code.recurse, vars: { n: h.n, leterPos: h.leterPos } };
    if (prog.hops === 0 && frac < 0.08) return { line: code.call, vars: { i: c.from } };
    if (frac < 0.12) return { line: code.base, vars: { n: h.n, originalSequenceLength: n } };
    if (frac < 0.25) return { line: code.inverse, vars: { n: h.arg } };
    if (frac < 0.35) return { line: code.aprox, vars: { n: h.n, aproxLeterPos: h.aproxLeterPos } };
    if (frac < 0.45) return { line: code.trunc, vars: { aproxLeterPos: h.aproxLeterPos, truncAprox: h.truncAprox } };
    if (frac < 0.6) return { line: code.reminder, vars: { aproxLeterPos: h.aproxLeterPos, truncAprox: h.truncAprox, reminder: h.reminder } };
    if (frac < 0.75) return { line: code.leterPos, vars: { truncAprox: h.truncAprox, reminder: h.reminder, leterPos: h.leterPos } };
    return { line: code.recurse, vars: { leterPos: h.leterPos, originalSequenceLength: n } };
  }
  if (m.file === "reference") {
    const code = CODE[`${m.part}:reference`];
    if (beat.kind === "intro") return { line: code.parse, vars: {} };
    if (beat.kind === "parse") return frac < 0.5 ? { line: code.parse, vars: { seed, start, length } } : { line: code.read, vars: { firstPosition: m.chains[0]?.from ?? 0 } };
    if (done) return { line: code.end, vars: { output: q(m.answer) } };
    const c = m.chains[prog.chain]!;
    const h = c.hops[prog.hops] as ReferenceHop | undefined;
    if (!h) return prog.landed ? { line: code.letter, vars: { position: c.end, letter: q(c.letter) } } : { line: code.loop, vars: { position: c.end, "seed.length": n } };
    if (beat.kind === "letter") return { line: code.loop, vars: { position: h.position, source: h.source } };
    if (prog.hops === 0 && frac < 0.08) return { line: code.each, vars: { i: c.index, position: c.from } };
    if (frac < 0.12) return { line: code.loop, vars: { position: h.position, "seed.length": n } };
    if (frac < 0.3) return { line: code.guess, vars: { appended: h.appended, previous: h.guess } };
    if (frac < 0.38) return { line: code.down, vars: { previous: h.guess - h.down, "previous--": h.down } };
    if (frac < 0.45) return { line: code.up, vars: { previous: h.step - 1, "previous++": h.up } };
    if (frac < 0.6) return { line: code.offset, vars: { step: h.step, offsetInBlock: h.offsetInBlock } };
    return { line: code.source, vars: { step: h.step, offsetInBlock: h.offsetInBlock, source: h.source } };
  }
  const code = CODE["2:"];
  if (beat.kind === "intro") return { line: code.parse, vars: {} };
  if (beat.kind === "parse") return frac < 0.5 ? { line: code.parse, vars: { seed } } : { line: code.start, vars: { start: start + PUZZLE_SHIFT, length, n } };
  if (done) return { line: code.end, vars: { password: q(m.answer) } };
  const c = m.chains[prog.chain]!;
  const h = c.hops[prog.hops] as AleixHop | undefined;
  if (!h) return prog.landed ? { line: code.call, vars: { p: c.from, password: q(solutionSoFar(m, prog.chain, true)) } } : { line: code.letter, vars: { p: c.end, "seed[p - 1]": q(c.letter) } };
  const { climb } = hopPhases(beat, h);
  const f = prog.hopFrac;
  if (beat.kind === "hop" && prog.hops === 0 && f < 0.04) return { line: code.call, vars: { p: c.from } };
  if (f < climb) {
    const k = 1 + Math.floor((h.k - 1) * clamp(f / climb, 0, 1));
    if (f < 0.04) return { line: code.k, vars: { p: h.p, k: 1 } };
    return { line: code.search, vars: { p: h.p, k, "fin(k, n)": fin(k, n) } };
  }
  const rest = (f - climb) / (1 - climb);
  if (rest < 0.35) return { line: code.j, vars: { k: h.k, "fin(k - 1, n)": h.finPrev, j: h.j } };
  if (rest < 0.7) return { line: code.q, vars: { k: h.k, j: h.j, q: h.q } };
  return { line: code.hop, vars: { p: h.q } };
}

// --- part 1: following positions on the staircase (Arnau, the reference) ----------------------------------

function drawChainStair(scene: Scene, t: number, m: ChainModel) {
  const { theme, ctx } = scene;
  const { seed, start, length } = m.puzzle;
  const n = seed.length;
  const last = start + length - 1;
  let rows = 1;
  while (rowStart(rows, n) + rows - 1 < last) rows++;
  const st = stairOf(scene, rows);
  const { beat, frac } = beatAt(scene.schedule, t);
  const done = t >= scene.schedule.answerAt;
  const prog = chainProgress(m, beat, frac);
  const names = nameOfFile(m);

  drawStairFrame(scene, st, (r) => (r === 0 ? names.seed : m.file === "reference" ? `step ${r}` : String(r)));
  for (let p = 1; p <= n; p++) drawLetter(scene, st, p, seed[p - 1]!, theme.text);
  if (beat.kind !== "intro") drawWindowBracket(scene, st, start, length, theme.inkSoft, "");

  const drawPath = (positions: number[], upto: number, partial: number, color: string, width: number) => {
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = width;
    for (let j = 0; j < upto && j + 1 < positions.length; j++) {
      const [ax, ay] = cellCenter(st, positions[j]!);
      const [bx0, by0] = cellCenter(st, positions[j + 1]!);
      const f = j === upto - 1 ? partial : 1;
      const bx = ax + (bx0 - ax) * f;
      const by = ay + (by0 - ay) * f;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.stroke();
      if (f > 0.05) arrowHead(ctx, bx, by, Math.atan2(by - ay, bx - ax), clamp(st.cell * 0.35, 4, 8));
    }
  };

  // Finished letters: their path faint and every cell on it with the letter.
  const finished = done ? m.chains.length : prog.chain + (prog.landed ? 1 : 0);
  for (let c = 0; c < Math.min(finished, m.chains.length); c++) {
    const ch = m.chains[c]!;
    const ps = chainPositions(m, ch);
    drawPath(ps, ps.length - 1, 1, theme.inkSoft, 1);
    for (const p of ps.slice(1)) if (p > n) drawLetter(scene, st, p, ch.letter, theme.muted, theme.inkTint);
    drawLetter(scene, st, ps[0]!, ch.letter, theme.accent, theme.inkTint);
  }

  // The current letter.
  if (!done && prog.chain >= 0 && prog.chain < m.chains.length) {
    const ch = m.chains[prog.chain]!;
    const ps = chainPositions(m, ch);
    const h = ch.hops[prog.hops];
    let partial = 1;
    let upto = prog.hops;
    if (h) {
      const { work } = hopPhases(beat, h);
      partial = clamp((prog.hopFrac - work) / (1 - work), 0, 1);
      upto = prog.hops + (partial > 0 ? 1 : 0);
    }
    drawPath(ps, upto, partial, theme.accent, 1.8);
    const cur = ps[Math.min(prog.hops, ps.length - 1)]!;
    outlineCells(scene, st, ps[0]!, ps[0]!, theme.accent, 2.2);
    outlineCells(scene, st, cur, cur, theme.accent, 2.2, theme.inkTint);
    if (cur <= n) drawLetter(scene, st, cur, seed[cur - 1]!, theme.accent);
    if (prog.landed) drawLetter(scene, st, ps[0]!, ch.letter, theme.accent, theme.inkTint);
    const [x, y] = cellXY(st, cur);
    const own = m.oneBased ? cur : cur - 1;
    if (st.cell >= 6) drawLabel(scene, `${names.pos} = ${own}`, x + st.cw + 4, y + st.ch / 2, "left", theme.accent, 10);
  }
  if (done) outlineCells(scene, st, start, last, theme.accent, 2);

  drawChainPanel(scene, m, beat, frac, prog, done);
  const jumps = m.chains.reduce((s, c) => s + c.hops.length, 0);
  drawHud(scene, [`SEED ${seed}`, `START ${start}`, `LENGTH ${length}`, "STRING NEVER BUILT", `${jumps} JUMPS`]);
  drawAnswer(scene, t, m.printed);
  scene.status(
    done
      ? `Answer: ${m.printed}`
      : prog.chain >= 0
        ? `letter ${prog.chain + 1} / ${m.chains.length} · jump ${Math.min(prog.hops + 1, m.chains[prog.chain]!.hops.length)} / ${m.chains[prog.chain]!.hops.length} · ${names.sol} ${q(solutionSoFar(m, prog.chain, prog.landed))}`
        : "reading",
  );
}

// --- part 2: the log ladder ------------------------------------------------------------------------------

const YMAX = 14.6;

interface Ladder {
  plot: Rect;
  colW: number;
  seedX: number;
  seedY: number;
  seedCell: number;
  pwY: number;
  y(p: number): number;
  x(i: number): number;
}

function ladderOf(scene: Scene, m: ChainModel): Ladder {
  const { plane } = scene;
  const axisW = 52;
  const topH = 40;
  const bottomH = 44;
  const plot = { x: plane.x + axisW, y: plane.y + topH, w: plane.w - axisW - 10, h: plane.h - topH - bottomH };
  const L = Math.max(1, m.chains.length);
  const colW = plot.w / L;
  const n = m.puzzle.seed.length;
  const seedCell = Math.min(26, (plot.w - 20) / Math.max(1, n));
  return {
    plot,
    colW,
    seedCell,
    seedX: plot.x + (plot.w - seedCell * n) / 2,
    seedY: plot.y + plot.h + 14,
    pwY: plane.y + 4,
    y: (p) => plot.y + plot.h * (1 - Math.log10(Math.max(1, p)) / YMAX),
    x: (i) => plot.x + (i + 0.5) * colW,
  };
}

const SUPER = "⁰¹²³⁴⁵⁶⁷⁸⁹";
const pow10 = (e: number) => (e === 0 ? "1" : e === 1 ? "10" : `10${[...String(e)].map((d) => SUPER[Number(d)]).join("")}`);

function drawLadder(scene: Scene, t: number, m: ChainModel) {
  const { theme, ctx } = scene;
  const { seed, start, length } = m.puzzle;
  const n = seed.length;
  const L = ladderOf(scene, m);
  const { plot } = L;
  const { beat, frac } = beatAt(scene.schedule, t);
  const done = t >= scene.schedule.answerAt;
  const prog = chainProgress(m, beat, frac);
  const names = nameOfFile(m);

  // Axis: a dotted line per decade.
  ctx.font = `10px ${theme.font}`;
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  for (let e = 0; e <= 14; e++) {
    const y = L.y(10 ** e);
    ctx.fillStyle = theme.gridDot;
    for (let x = plot.x; x <= plot.x + plot.w; x += 4) ctx.fillRect(x, y, 1, 1);
    if (e % (plot.h < 260 ? 3 : 1) === 0 || e === 14) {
      ctx.fillStyle = theme.muted;
      ctx.fillText(pow10(e), plot.x - 6, y);
    }
  }
  ctx.strokeStyle = theme.border;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(plot.x + 0.5, plot.y);
  ctx.lineTo(plot.x + 0.5, plot.y + plot.h);
  ctx.stroke();

  // The seed's band: positions 1..n.
  const yn = L.y(n);
  ctx.fillStyle = theme.inkTint;
  ctx.fillRect(plot.x + 1, yn, plot.w, L.y(1) - yn);
  ctx.fillStyle = theme.muted;
  ctx.textAlign = "left";
  ctx.fillText(names.seed, plot.x + 4, (yn + L.y(1)) / 2);

  // The start the file computes: its own constant.
  if (beat.kind !== "intro") {
    const shiftY = L.y(m.shift);
    ctx.strokeStyle = theme.accent;
    ctx.globalAlpha = 0.6;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(plot.x, shiftY);
    ctx.lineTo(plot.x + plot.w, shiftY);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
    const label = m.file === "arnau" ? "+100000000000000" : m.file === "reference" ? "+ START_SHIFT (100000000000000)" : "+ 100000000000000";
    drawLabel(scene, label, plot.x + plot.w, shiftY + 12, "right", theme.accent, 10);
  }

  // The seed's letters under the plot.
  ctx.font = `${Math.round(clamp(L.seedCell * 0.55, 8, 13))}px ${theme.font}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (let s = 0; s < n; s++) {
    const x = L.seedX + s * L.seedCell;
    ctx.strokeStyle = theme.border;
    ctx.strokeRect(x + 0.5, L.seedY + 0.5, L.seedCell - 1, L.seedCell - 1);
    ctx.fillStyle = theme.text;
    ctx.fillText(seed[s]!, x + L.seedCell / 2, L.seedY + L.seedCell / 2 + 0.5);
  }

  const finished = done ? m.chains.length : prog.chain + (prog.landed ? 1 : 0);
  const bulge = Math.min(L.colW * 0.42, 26);

  const drawHops = (c: Chain, upto: number, partial: number, color: string, width: number, dots: boolean) => {
    const ps = chainPositions(m, c);
    const x = L.x(c.index);
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = width;
    for (let j = 0; j < upto && j + 1 < ps.length; j++) {
      const ya = L.y(ps[j]!);
      const yb = L.y(ps[j + 1]!);
      const f = j === upto - 1 ? partial : 1;
      ctx.beginPath();
      // A bow to the right, drawn up to f.
      const steps = 16;
      for (let s = 0; s <= steps * f; s++) {
        const u = s / steps;
        const px = x + bulge * 4 * u * (1 - u);
        const py = ya + (yb - ya) * u;
        if (s === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    if (dots) {
      for (let j = 0; j <= Math.min(upto, ps.length - 1); j++) {
        if (j === upto && partial < 1 && j > 0) continue;
        ctx.beginPath();
        ctx.arc(x, L.y(ps[j]!), 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  };

  const toSeed = (c: Chain, color: string) => {
    const ps = chainPositions(m, c);
    const x = L.x(c.index);
    const y = L.y(ps.at(-1)!);
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    if (c.seedIndex >= 0 && c.seedIndex < n) ctx.lineTo(L.seedX + (c.seedIndex + 0.5) * L.seedCell, L.seedY);
    else ctx.lineTo(x, L.seedY);
    ctx.stroke();
  };

  // Password cells on top.
  const cellH = 22;
  ctx.font = `${Math.round(clamp(L.colW * 0.5, 9, 13))}px ${theme.font}`;
  for (const c of m.chains) {
    const x = L.x(c.index);
    const w = Math.min(L.colW - 3, 24);
    ctx.strokeStyle = c.index === prog.chain && !done ? theme.accent : theme.border;
    ctx.lineWidth = 1;
    ctx.strokeRect(x - w / 2 + 0.5, L.pwY + 0.5, w - 1, cellH - 1);
    if (c.index < finished) {
      ctx.fillStyle = theme.inkTint;
      ctx.fillRect(x - w / 2 + 1, L.pwY + 1, w - 2, cellH - 2);
      ctx.fillStyle = theme.accent;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(c.letter === "undefined" ? "?" : c.letter, x, L.pwY + cellH / 2 + 0.5);
    }
  }

  for (let c = 0; c < Math.min(finished, m.chains.length); c++) {
    const ch = m.chains[c]!;
    drawHops(ch, ch.hops.length, 1, theme.inkSoft, 1.2, true);
    toSeed(ch, theme.inkSoft);
  }

  if (!done && prog.chain >= 0 && prog.chain < m.chains.length) {
    const ch = m.chains[prog.chain]!;
    const ps = chainPositions(m, ch);
    const x = L.x(ch.index);
    const h = ch.hops[prog.hops];
    let partial = 1;
    let upto = prog.hops;
    if (h) {
      const { climb, work } = hopPhases(beat, h);
      partial = clamp((prog.hopFrac - work) / (1 - work), 0, 1);
      upto = prog.hops + (partial > 0 ? 1 : 0);
      const yFrom = L.y(ps[prog.hops]!);
      if (h.kind === "aleix") {
        // `while (fin(k, n) < p) k++`: from block 1 up to p's block.
        const share = clamp(prog.hopFrac / climb, 0, 1);
        const k = 1 + Math.floor((h.k - 1) * share);
        const top = L.y(fin(k, n));
        const bottom = L.y(fin(1, n));
        ctx.fillStyle = theme.accent;
        ctx.globalAlpha = 0.25;
        ctx.fillRect(x - 4, top, 8, bottom - top);
        ctx.globalAlpha = 1;
        ctx.fillRect(x - 6, top - 1, 12, 2);
        if (beat.detail || prog.hopFrac < climb) drawLabel(scene, `k = ${fmt(k)}`, x + 9, top, "left", theme.accent, 10);
      } else if (beat.detail && prog.hopFrac < work + 0.1 && prog.hopFrac >= (h.kind === "arnau" ? 0.35 : 0.45)) {
        ctx.fillStyle = theme.accent;
        ctx.fillRect(x - 8, yFrom - 1, 16, 2);
        const text = h.kind === "arnau" ? `truncAprox = ${h.truncAprox}` : `step = ${h.step}`;
        drawLabel(scene, text, x + bulge + 6, yFrom - 16, "left", theme.accent, 10);
      }
    }
    drawHops(ch, upto, partial, theme.accent, 2, true);
    ctx.fillStyle = theme.accent;
    ctx.beginPath();
    ctx.arc(x, L.y(ps[Math.min(prog.hops, ps.length - 1)]!), 4, 0, Math.PI * 2);
    ctx.fill();
    if (beat.detail) {
      const cur = ps[Math.min(prog.hops + (partial >= 1 ? 1 : 0), ps.length - 1)]!;
      drawLabel(scene, `${names.pos} = ${m.oneBased ? cur : cur - 1}`, x + bulge + 6, L.y(cur), "left", theme.accent, 10);
    }
    if (prog.hops >= ch.hops.length) toSeed(ch, theme.accent);
    if (prog.hops >= ch.hops.length && ch.seedIndex >= 0 && ch.seedIndex < n) {
      ctx.strokeStyle = theme.accent;
      ctx.lineWidth = 2;
      ctx.strokeRect(L.seedX + ch.seedIndex * L.seedCell + 1, L.seedY + 1, L.seedCell - 2, L.seedCell - 2);
    }
  }

  drawChainPanel(scene, m, beat, frac, prog, done);
  const jumps = m.chains.reduce((s, c) => s + c.hops.length, 0);
  const startText = `START ${start} + 100000000000000`;
  const hud = [`SEED ${seed}`, startText, `LENGTH ${length}`, "LOG SCALE", `${jumps} JUMPS`];
  if (m.file === "aleix") hud.push(`k++ ×${fmt(incrementsSoFar(m, m.chains.length, 0, 0))}`);
  drawHud(scene, hud);
  drawAnswer(scene, t, m.printed, 0.45);
  scene.status(
    done
      ? `Answer: ${m.printed}`
      : prog.chain >= 0
        ? `letter ${prog.chain + 1} / ${m.chains.length} · jump ${Math.min(prog.hops + 1, m.chains[prog.chain]!.hops.length)} / ${m.chains[prog.chain]!.hops.length} · ${names.sol} ${q(solutionSoFar(m, prog.chain, prog.landed))}`
        : "reading",
  );
}

// --- sound and chapters ---------------------------------------------------------------------------------

function soundCues(scene: Scene): SoundCue[] {
  const { schedule, model } = scene;
  const cues: SoundCue[] = [];
  let pops = 0;
  for (const beat of schedule.beats) {
    switch (beat.kind) {
      case "parse":
        cues.push({ at: beat.start, sound: "tick", gain: 0.3, pitch: scaleStep(0) });
        break;
      case "step":
        if (pops++ < 300) cues.push({ at: beat.start + beat.dur * (beat.detail ? 0.7 : 0.1), sound: "pop", gain: 0.2, pitch: scaleStep(pops % 5) });
        break;
      case "hop":
        if (beat.climb && beat.climb > 0.3) cues.push({ at: beat.start, sound: "riser", gain: 0.18, duration: beat.dur * beat.climb });
        cues.push({ at: beat.start + beat.dur * 0.8, sound: "tick", gain: 0.3, pitch: scaleStep(4 - (beat.j % 6)) });
        break;
      case "letter":
        cues.push({ at: beat.start, sound: "whoosh", gain: 0.15 });
        cues.push({ at: beat.start + beat.dur * 0.9, sound: "coin", gain: 0.4, pitch: scaleStep(3 + (beat.i % 4)) });
        break;
      case "land":
        cues.push({ at: beat.start + beat.dur * 0.3, sound: "coin", gain: 0.55, pitch: scaleStep(3 + (beat.i % 4)) });
        break;
      case "window":
        cues.push({ at: beat.start, sound: "ding", gain: 0.4, pitch: scaleStep(2) });
        break;
      default:
        break;
    }
  }
  void model;
  cues.push({ at: schedule.answerAt, sound: "boom" });
  cues.push({ at: schedule.answerAt, sound: "jackpot", gain: 0.9 });
  return cues.sort((a, b) => a.at - b.at);
}

function chapters(schedule: Schedule): Chapter[] {
  return schedule.beats.filter((b) => b.chapter).map((b) => ({ label: b.chapter!, start: b.start }));
}

// --- entry point -------------------------------------------------------------------------------------------

function inputLabel(text: string): string {
  const seed = /Seed: (\w+)/.exec(text)?.[1] ?? "?";
  const start = /start: (\d+)/.exec(text)?.[1] ?? "?";
  const length = /length: (\d+)/.exec(text)?.[1] ?? "?";
  return `${seed} · ${start} · ${length} letters`;
}

export default defineVisualization({
  options: [
    {
      id: "version",
      label: "Input",
      choices: [
        { value: "small", label: `Sample · ${inputLabel(sample)}` },
        { value: "full", label: (input) => `${input.name} · ${inputLabel(input.text)}`, needsInput: true },
      ],
    },
  ],

  run({ canvas, ctx, width, height, input, part, variant, options, play, status, onResize, onThemeChange }) {
    const text = options.version === "full" ? input : sample;
    let model: Day8Model;
    try {
      model = solve(text, part, variant ?? "");
    } catch {
      status("This input isn't a seed, a start and a length");
      return;
    }
    const schedule = model.kind === "build" ? scheduleBuild(model) : scheduleChain(model);
    const rank = new Map([...new Set(model.puzzle.seed)].sort().map((c, i) => [c, i] as [string, number]));
    const scene: Scene = { ctx, theme: readTheme(canvas), width, height, part, model, schedule, rank, status, ...frameOf(width, height) };
    onResize((s) => Object.assign(scene, { width: s.width, height: s.height }, frameOf(s.width, s.height)));
    onThemeChange(() => (scene.theme = readTheme(canvas)));
    const draw = (t: number) => {
      ctx.clearRect(0, 0, scene.width, scene.height);
      if (model.kind === "build") drawBuild(scene, t, model);
      else if (part === 1) drawChainStair(scene, t, model);
      else drawLadder(scene, t, model);
    };
    const trace = (t: number): Trace => (model.kind === "build" ? traceBuild(scene, t, model) : traceChain(scene, t, model));
    play({ duration: schedule.duration, draw, autoSpeed: autoSpeedOf(schedule), chapters: chapters(schedule), trace, cues: soundCues(scene) });
  },
});
