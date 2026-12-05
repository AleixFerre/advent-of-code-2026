/**
 * Day 4, replayed as each file runs it.
 *
 * At the top, the barcode as the loop reads it: a tape, left to right, with
 * the cursor on `i`. A line drops from the cursor to the slot `i % k` it lands
 * in, and under the slots the same barcode is folded into rows of `k`: position
 * `i` sits in row `i / k`, column `i % k`, so every column is one of the
 * printer's instructions repeated down the rows. `k` fits when no column holds
 * two different colours: the fold shows plain vertical stripes.
 *
 * Row 0 of the fold can only fill slots: each of its positions is the first to
 * land in its slot, so nothing can clash before row 1. That is why the files
 * that fill the slots first need about `k` passes to throw a `k` out, and why
 * part 2's chart has a guide line at `passes = k`.
 *
 * The slots are drawn as each file holds them:
 * - Aleix's `visited` is a Map, new for every `k`: only the keys set so far exist.
 * - Arnau's `refs` is an array of `size` slots filled with `"?"`, new for every `size`.
 * - Joel's part 1 `pattern` is a `char[]` of zeros, new for every `patternLength`.
 * - Joel's part 2 first copies the known colours out (`knownIndices`,
 *   `knownValues`): a second tape without the `?`, which its loop walks
 *   instead of the barcode. Its `patternTracker` is one `char[]` as long as
 *   the barcode, reused: after every `patternLength` it resets the slots listed
 *   in `modifiedInThisRound`.
 * - The reference screens each `k` first (`clashesWithNeighbour`): it compares
 *   `i` with `i + k`, `k` apart on the tape and one above the other in the
 *   fold, and only a `k` that survives gets the full check into `slots`, a
 *   `Uint16Array` of zeros.
 * Aleix's and the reference's loops stop below the length (the length is
 * returned unchecked); Arnau's and Joel's try it, and it always fits.
 *
 * Part 1 lists the barcodes on the left, each with its answer once found, and
 * adds them up in the total box. Part 2 has one long barcode, and a bar per
 * `k` shows the passes its loops made before they stopped.
 *
 * The "All four" view races the four files on the same input: every lane
 * spends loop passes at the same rate, so the one with the least work
 * finishes first. Part 2's lanes draw their passes per `k` on one scale.
 *
 * On the sample every pass is a step of its own; on the random input each
 * `k` (part 2) or barcode (part 1) is swept in one go. Everything is drawn
 * from the timeline position alone, so it can be scrubbed. Drawn like a
 * blueprint, as the other days, with the puzzle's six colours as data.
 *
 * Sounds: a tick per pass (per `k` when sweeping), a low pop on a clash, a
 * coin when `k` fits (or a lane finishes), and a bass drop and a jackpot on
 * the answer.
 */
import type { Part } from "../../domain/day";
import { scaleStep, type SoundCue } from "../../domain/sound";
import { defineVisualization, type Chapter, type Timeline, type Trace } from "../../domain/visualization";
import { costs, slotFillOrder, slotsAfter, solve, UNKNOWN, type Day4Model, type Run, type Try } from "./model";
import sample1 from "./sample.txt?raw";
import sample2 from "./sample-2.txt?raw";

type Version = "small" | "full";
type View = "one" | "race";

const PAD = 16;
const HUD_Y = 24;
const TOP = 48;
const MAX_CELL = 32;
/** Narrower than this, cells stop being squares and stretch to fill the height. */
const MIN_SQUARE = 6;
/** Shortest a row of the fold gets; more rows than fit scroll. */
const MIN_ROW = 4;
/** Shortest a row gets while its cells are wide enough to read (the fold scrolls instead). */
const READABLE_ROW = 10;
/** Room above the fold for the slots and their labels. */
const SLOT_ROOM = 40;
/** The tape: its height, and the widths its cells keep to (narrower, it scrolls with the cursor). */
const TAPE_H = 20;
const MIN_TAPE = 6;
const MAX_TAPE = 24;
/** Between the tape and the slots: the line from the cursor to its slot. */
const LINK_ROOM = 30;
const BOX_H = 48;

// Timing, in timeline seconds at 1×.
const START = 0.6;
const DETAIL = { head: 0.45, step: 0.28, tail: 0.7, fitTail: 1.4, unchecked: 1.6, gap: 0.3, read: 0.07 };
const SWEEP = { run: 0.5, try: 0.4, fit: 2.6, unchecked: 1.4, read: 1.8, tailShare: 0.25 };
const REVEAL = 0.5;
const OUTRO = 2.5;
/** The "All four" race: timeline seconds the slowest file takes. */
const RACE = 14;
/** Real seconds the scan takes to slow down by a factor of e before the answer (256× to 1× in 1 s). */
const BRAKE = 1 / Math.log(256);

/** The puzzle's colours. */
const COLORS: Record<string, string> = {
  r: "#e5484d",
  o: "#f76b15",
  y: "#f2b600",
  g: "#30a46c",
  b: "#0090ff",
  v: "#8e4ec6",
};

// --- math helpers ------------------------------------------------------------

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const ease = (p: number) => (p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2);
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

// --- names and code lines ----------------------------------------------------

/** What a file calls things, so labels, the status line and the trace use its own names. */
interface Names {
  /** The barcode. */
  code: string;
  /** The number of instructions being tried. */
  k: string;
  /** The loop's position. */
  i: string;
  /** The slot of position `i`. */
  slot: string;
  /** The slots. */
  slots: string;
  /** The answer (part 1: the running sum). */
  total: string;
  /** How the file computes the slot, as written. */
  slotExpr: string;
  /** The slots, as the file makes them. */
  slotsKind: string;
}

function namesOf(part: Part, variant: string): Names {
  if (variant === "arnau") {
    return { code: "barcode", k: "size", i: "n", slot: "i", slots: "refs", total: part === 1 ? "sum" : "minPeriod(input)", slotExpr: "n % size", slotsKind: 'new Array(size).fill("?")' };
  }
  if (variant === "joel") {
    return part === 1
      ? { code: "barcode", k: "patternLength", i: "charIndex", slot: "patternIndex", slots: "pattern", total: "totalInstructions", slotExpr: "charIndex % patternLength", slotsKind: "new char[patternLength]" }
      : { code: "barcode", k: "patternLength", i: "originalPos", slot: "patternIdx", slots: "patternTracker", total: "minInstructions", slotExpr: "originalPos % patternLength", slotsKind: "char[barcodeLength], reused" };
  }
  if (variant === "reference") {
    return { code: "barcode", k: "k", i: "i", slot: "slot", slots: "slots", total: part === 1 ? "total" : "minInstructions(barcode)", slotExpr: part === 1 ? "(i - from) % k" : "i % k", slotsKind: "new Uint16Array(k)" };
  }
  return { code: "code", k: "k", i: "i", slot: "codeIndex", slots: "visited", total: "total", slotExpr: "i % k", slotsKind: "new Map() per k" };
}

/** The lines of a file the trace points at, each found exactly once in it. */
export interface Code {
  start: string;
  /** Part 1: the call for each barcode. */
  run?: string;
  /** Joel's part 2: reading `knownIndices` (a known colour, and the `?` check). */
  readKnown?: string;
  readSkip?: string;
  loop: string;
  /** The slots made for each `k` (the reference: for its full check). */
  init: string;
  /** The reference's screen of a neighbour pair. */
  screen?: string;
  /** The first line of a pass. */
  pass: string;
  /** Skipping a `?` (Joel's part 2 never sees one). */
  unknown?: string;
  assign: string;
  compare: string;
  clash: string;
  /** Joel's part 2: emptying the slots it filled. */
  reset?: string;
  fits: string;
  /** Aleix's and the reference's: the length, returned unchecked. */
  unchecked?: string;
  end: string;
}

/** By `part:variant` ("" is Aleix's). */
export const CODE: Record<string, Code> = {
  // `day4-1-aleix.ts`.
  "1:": {
    start: "let total = 0;",
    run: "total += getMinimumInstructions(code);",
    loop: "outer: for (let k = 1; k < code.length; k++)",
    init: "const visited = new Map<number, string>();",
    pass: "const codeIndex = i % k;",
    unknown: "if (isUnknown(code[i])) continue;",
    assign: "visited.set(codeIndex, code[i]);",
    compare: "if (currentLetterToCheckWith !== code[i])",
    clash: "continue outer;",
    fits: "return k;",
    unchecked: "return code.length;",
    end: "console.log(total);",
  },
  // `day4-2-aleix.ts`.
  "2:": {
    start: "const code = (await Bun.file(path).text()).split('\\n').join('');",
    loop: "outer: for (let k = 1; k < code.length; k++)",
    init: "const visited = new Map<number, string>();",
    pass: "const codeIndex = i % k;",
    unknown: "if (isUnknown(code[i])) continue;",
    assign: "visited.set(codeIndex, code[i]);",
    compare: "if (currentLetterToCheckWith !== code[i])",
    clash: "continue outer;",
    fits: "return k;",
    unchecked: "return code.length;",
    end: "console.log(total);",
  },
  // `day4-1-arnau.ts`.
  "1:arnau": {
    start: 'const emptyColor = "?";',
    run: "console.log(input.reduce((sum, b) => sum + minPeriod(b), 0));",
    loop: "for (let size = 1; size <= barcode.length; size++)",
    init: "const refs: string[] = new Array(size).fill(emptyColor);",
    pass: "const i = n % size;",
    unknown: "if (s === emptyColor) return true;",
    assign: "if (refs[i] === emptyColor) {refs[i] = s; return true}",
    compare: "if (refs[i] === s) return true;",
    clash: "return false;",
    fits: "if (fits(barcode, size)) return size;",
    end: "console.log(input.reduce((sum, b) => sum + minPeriod(b), 0));",
  },
  // `day4-2-arnau.ts`.
  "2:arnau": {
    start: 'const emptyColor = "?";',
    loop: "for (let size = 1; size <= barcode.length; size++)",
    init: "const refs: string[] = new Array(size).fill(emptyColor);",
    pass: "const i = n % size;",
    unknown: "if (s === emptyColor) return true;",
    assign: "if (refs[i] === emptyColor) {refs[i] = s; return true}",
    compare: "if (refs[i] === s) return true;",
    clash: "return false;",
    fits: "if (fits(barcode, size)) return size;",
    end: "console.log(minPeriod(input));",
  },
  // `day4-1-joel.java`.
  "1:joel": {
    start: "long totalInstructions = calculateTotalInstructions(inputPath);",
    run: ".mapToLong(AOC26_D4_P1::findMinInstructionLength)",
    loop: "for (int patternLength = 1; patternLength <= barcodeLength; patternLength++)",
    init: "char[] pattern = new char[patternLength];",
    pass: "char currentChar = barcode.charAt(charIndex);",
    unknown: "if (currentChar != '?')",
    assign: "pattern[patternIndex] = currentChar;",
    compare: "if (pattern[patternIndex] != 0 && pattern[patternIndex] != currentChar)",
    clash: "return false;",
    fits: "return patternLength;",
    end: 'System.out.println("Total instructions required: " + totalInstructions);',
  },
  // `day4-2-joel.java`.
  "2:joel": {
    start: "StringBuilder unifiedBarcode = new StringBuilder();",
    readKnown: "knownIndices[knownCount] = charIndex;",
    readSkip: "if (currentChar != '?')",
    loop: "for (int patternLength = 1; patternLength <= barcodeLength; patternLength++)",
    init: "List<Integer> modifiedInThisRound = new ArrayList<>();",
    pass: "int patternIdx = originalPos % patternLength;",
    assign: "patternTracker[patternIdx] = color;",
    compare: "if (patternTracker[patternIdx] != 0 && patternTracker[patternIdx] != color)",
    clash: "conflictNotFound = false;",
    reset: "patternTracker[idx] = 0;",
    fits: "return patternLength;",
    end: 'System.out.println("Minimum instructions required: " + minInstructions);',
  },
  // `day4-1-reference.ts`.
  "1:reference": {
    start: "let total = 0;",
    run: "total += minInstructions(text, start, to);",
    loop: "for (let k = 1; k < length; k++)",
    init: "const slots = new Uint16Array(k);",
    screen: "if (a !== b && a !== UNKNOWN && b !== UNKNOWN) return true;",
    pass: "const color = text.charCodeAt(i);",
    unknown: "if (color === UNKNOWN) continue;",
    assign: "if (slots[slot] === 0) slots[slot] = color;",
    compare: "else if (slots[slot] !== color) return false;",
    clash: "else if (slots[slot] !== color) return false;",
    fits: "if (!clashesWithNeighbour(text, from, to, k) && fitsEverySlot(text, from, to, k)) return k;",
    unchecked: "return length;",
    end: "console.log(total);",
  },
  // `day4-2-reference.ts`.
  "2:reference": {
    start: "const barcode = parseBarcode(",
    loop: "for (let k = 1; k < barcode.length; k++)",
    init: "const slots = new Uint16Array(k);",
    screen: "if (a !== b && a !== UNKNOWN && b !== UNKNOWN) return true;",
    pass: "const color = barcode.charCodeAt(i);",
    unknown: "if (color === UNKNOWN) continue;",
    assign: "if (slots[slot] === 0) slots[slot] = color;",
    compare: "else if (slots[slot] !== color) return false;",
    clash: "else if (slots[slot] !== color) return false;",
    fits: "if (!clashesWithNeighbour(barcode, k) && fitsEverySlot(barcode, k)) return k;",
    unchecked: "return barcode.length;",
    end: "console.log(minInstructions(barcode));",
  },
};

// --- schedule ------------------------------------------------------------------

/** A stretch of the timeline: reading the known colours, one `k` tried, or the length returned unchecked. */
interface Beat {
  kind: "read" | "try" | "unchecked";
  run: number;
  /** Index in the run's tries. */
  tryIndex: number;
  start: number;
  /** Before the first step: the fold appears. */
  head: number;
  stepDur: number;
  steps: number;
  /** After the last step: the verdict. */
  tail: number;
  /** Steps (or beats, when sweeping) before this one, for the auto speed. */
  before: number;
}

const beatEnd = (b: Beat) => b.start + b.head + b.steps * b.stepDur + b.tail;

interface Schedule {
  beats: Beat[];
  starts: Float64Array;
  /** When each run's answer is known. */
  runEnds: Float64Array;
  scanEnd: number;
  answerAt: number;
  duration: number;
}

/** Steps of a try: the screen's pairs, the full check's passes and (Joel's part 2) the reset. */
const stepsOf = (model: Day4Model, t: Try) => t.screen + t.reads + (model.known ? 1 : 0);

function createSchedule(model: Day4Model, detail: boolean): Schedule {
  const beats: Beat[] = [];
  const runEnds = new Float64Array(model.runs.length);
  let t = START;
  let before = 0;
  const push = (beat: Omit<Beat, "start" | "before">, weight: number) => {
    beats.push({ ...beat, start: t, before });
    t = beatEnd(beats.at(-1)!);
    before += detail ? weight : 1;
  };

  if (model.known) {
    const n = model.runs[0]!.code.length;
    if (detail) push({ kind: "read", run: 0, tryIndex: -1, head: 0.3, stepDur: DETAIL.read, steps: n, tail: 0.4 }, 0);
    else push({ kind: "read", run: 0, tryIndex: -1, head: 0, stepDur: (SWEEP.read * 0.85) / Math.max(1, n), steps: n, tail: SWEEP.read * 0.15 }, 0);
  }

  model.runs.forEach((run, r) => {
    const beatsInRun = run.tries.length + (run.unchecked ? 1 : 0);
    run.tries.forEach((tr, i) => {
      const steps = stepsOf(model, tr);
      if (detail) {
        push({ kind: "try", run: r, tryIndex: i, head: DETAIL.head, stepDur: DETAIL.step, steps, tail: tr.fits ? DETAIL.fitTail : DETAIL.tail }, steps);
      } else {
        const dur = model.part === 1 ? SWEEP.run / Math.max(1, beatsInRun) : tr.fits ? SWEEP.fit : SWEEP.try;
        const tail = dur * SWEEP.tailShare;
        push({ kind: "try", run: r, tryIndex: i, head: 0, stepDur: steps > 0 ? (dur - tail) / steps : 0, steps, tail: steps > 0 ? tail : dur }, steps);
      }
    });
    if (run.unchecked) {
      const dur = detail ? DETAIL.unchecked : model.part === 1 ? SWEEP.run / Math.max(1, beatsInRun) : SWEEP.unchecked;
      push({ kind: "unchecked", run: r, tryIndex: -1, head: 0, stepDur: 0, steps: 0, tail: dur }, 4);
    }
    runEnds[r] = t;
    if (detail && model.part === 1) t += DETAIL.gap;
  });

  const scanEnd = t;
  const answerAt = scanEnd + REVEAL;
  return { beats, starts: Float64Array.from(beats.map((b) => b.start)), runEnds, scanEnd, answerAt, duration: answerAt + OUTRO };
}

/** Where the scan is at `t`. */
interface ScanState {
  beat?: Beat;
  /** Steps done in the beat, fractional (0 during the head). */
  stepsDone: number;
  /** In the beat's tail: the verdict. */
  inTail: boolean;
}

function scanAt(schedule: Schedule, t: number): ScanState {
  const k = lastAtOrBefore(schedule.starts, t);
  if (k < 0 || t >= schedule.scanEnd) return { stepsDone: 0, inTail: false };
  const beat = schedule.beats[k]!;
  const u = t - beat.start;
  const stepsDone = beat.steps > 0 ? clamp((u - beat.head) / beat.stepDur, 0, beat.steps) : 0;
  return { beat, stepsDone, inTail: u >= beat.head + beat.steps * beat.stepDur };
}

function autoSpeedOf(schedule: Schedule, detail: boolean): (t: number) => number {
  return (t) => {
    if (t < START || t > schedule.scanEnd) return 1;
    const k = Math.max(0, lastAtOrBefore(schedule.starts, t));
    const beat = schedule.beats[k]!;
    const into = clamp((t - beat.start) / Math.max(1e-9, beatEnd(beat) - beat.start), 0, 1);
    const done = detail ? beat.before + into * beat.steps : k + into;
    const speed = detail ? 1 + done / 40 : 1 + (done / 12) ** 2;
    return Math.min(speed, 1 + Math.max(0, schedule.scanEnd - t) / BRAKE);
  };
}

// --- what a step does ------------------------------------------------------------

type StepKind = "read" | "screen" | "pass" | "reset";

interface Step {
  kind: StepKind;
  /** The position read (the screen: the upper one of the pair). */
  pos: number;
  /** The full check's pass index (Joel's part 2: index into `known`). */
  pass: number;
  /** Share of the step done. */
  frac: number;
}

function stepAt(model: Day4Model, beat: Beat, stepsDone: number): Step | undefined {
  if (beat.steps === 0 || stepsDone >= beat.steps) return undefined;
  const s = Math.floor(stepsDone);
  const frac = stepsDone - s;
  if (beat.kind === "read") return { kind: "read", pos: s, pass: s, frac };
  const tr = model.runs[beat.run]!.tries[beat.tryIndex]!;
  if (s < tr.screen) return { kind: "screen", pos: s, pass: -1, frac };
  const pass = s - tr.screen;
  if (pass < tr.reads) return { kind: "pass", pos: model.known ? model.known[pass]! : pass, pass, frac };
  return { kind: "reset", pos: -1, pass: tr.reads, frac };
}

// --- layout --------------------------------------------------------------------

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface Layout {
  width: number;
  height: number;
  /** Part 1: the list of barcodes. */
  list?: Rect;
  /** The barcode as the loop reads it. */
  tape: Rect;
  /** Joel's part 2: `knownIndices` / `knownValues`, the barcode without its `?`. */
  knownTape?: Rect;
  /** The fold's cells (the slots go above). */
  fold: Rect;
  /** Part 2: passes per `k`. */
  chart?: Rect;
  box: Rect;
}

function layout(part: Part, width: number, height: number, knownTape: boolean): Layout {
  const box = { w: Math.min(220, width - 2 * PAD), h: BOX_H, x: 0, y: height - PAD - BOX_H };
  const left = part === 1 ? PAD + clamp(width * 0.28, 120, 260) + 24 : PAD;
  const right = width - PAD;
  const tape = { x: left, y: TOP + 10, w: right - left, h: TAPE_H };
  let bottom = tape.y + tape.h;
  let known: Rect | undefined;
  if (knownTape) {
    known = { x: left, y: bottom + 22, w: right - left, h: TAPE_H };
    bottom = known.y + known.h;
  }
  const foldY = bottom + LINK_ROOM + SLOT_ROOM;
  if (part === 1) {
    box.x = left + (right - left - box.w) / 2;
    return {
      width,
      height,
      list: { x: PAD, y: TOP, w: left - 24 - PAD, h: height - TOP - PAD },
      tape,
      fold: { x: left, y: foldY, w: right - left, h: Math.max(20, box.y - 40 - foldY) },
      box,
    };
  }
  box.x = (width - box.w) / 2;
  const below = box.y - 12;
  const chartH = clamp((below - foldY) * 0.38, 60, 160);
  return {
    width,
    height,
    tape,
    knownTape: known,
    fold: { x: PAD, y: foldY, w: width - 2 * PAD, h: Math.max(20, below - chartH - 52 - foldY) },
    chart: { x: PAD + 34, y: below - chartH, w: width - 2 * PAD - 34, h: chartH - 16 },
    box,
  };
}

/** The fold of `n` positions at width `k`, scrolled so `focusRow` is visible. */
interface Fold {
  k: number;
  n: number;
  x0: number;
  y0: number;
  cw: number;
  ch: number;
  firstRow: number;
  rows: number;
  totalRows: number;
}

function foldOf(area: Rect, n: number, k: number, focusRow: number): Fold {
  const totalRows = Math.max(1, Math.ceil(n / k));
  const cw = Math.min(MAX_CELL, area.w / k);
  // Wide cells stay readable (the fold scrolls instead); thin ones stretch to fit the rows.
  const ch = cw >= MIN_SQUARE ? Math.min(cw, Math.max(READABLE_ROW, area.h / totalRows)) : clamp(area.h / totalRows, MIN_ROW, MAX_CELL);
  const rows = clamp(Math.floor(area.h / ch), 1, totalRows);
  const firstRow = focusRow >= rows - 1 ? clamp(focusRow - rows + 2, 0, totalRows - rows) : 0;
  return { k, n, cw, ch, rows, firstRow, totalRows, x0: area.x + (area.w - k * cw) / 2, y0: area.y };
}

const cellX = (f: Fold, pos: number) => f.x0 + (pos % f.k) * f.cw;
const cellY = (f: Fold, pos: number) => f.y0 + (Math.floor(pos / f.k) - f.firstRow) * f.ch;
const visible = (f: Fold, pos: number) => {
  const row = Math.floor(pos / f.k);
  return pos >= 0 && pos < f.n && row >= f.firstRow && row < f.firstRow + f.rows;
};

/** A tape of `n` cells in a row, scrolled so `focus` is in view when they don't all fit. */
interface Strip {
  x0: number;
  y: number;
  h: number;
  cell: number;
  first: number;
  count: number;
  n: number;
}

function stripOf(area: Rect, n: number, focus: number): Strip {
  const cell = clamp(area.w / Math.max(1, n), MIN_TAPE, MAX_TAPE);
  const count = Math.min(n, Math.floor(area.w / cell));
  const first = count >= n ? 0 : clamp(Math.round(focus) - Math.floor(count / 2), 0, n - count);
  return { x0: area.x + (area.w - count * cell) / 2, y: area.y, h: area.h, cell, first, count, n };
}

const stripX = (s: Strip, idx: number) => s.x0 + (idx - s.first) * s.cell;
const inStrip = (s: Strip, idx: number) => idx >= s.first && idx < s.first + s.count;

// --- theme ---------------------------------------------------------------------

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

// --- scene ---------------------------------------------------------------------

interface Scene extends Layout {
  ctx: CanvasRenderingContext2D;
  theme: Theme;
  model: Day4Model;
  schedule: Schedule;
  detail: boolean;
  names: Names;
  code: Code;
  /** Part 1: where each barcode starts in the input (the reference reads it in place). */
  offsets: Int32Array;
  /** Part 2's chart: the tallest bar. */
  chartMax: number;
  /** Part 2: the passes each try costs (`costs` in the model). */
  cost: number[];
  status(text: string): void;
}

// --- drawing -------------------------------------------------------------------

/** A small label on a translucent pill, kept on the canvas. */
function drawLabel(scene: Pick<Scene, "ctx" | "theme" | "width" | "height">, text: string, x: number, y: number, align: "left" | "right" | "center", color: string, size = 10) {
  const { ctx, theme } = scene;
  ctx.font = `${size}px ${theme.font}`;
  const w = ctx.measureText(text).width + 8;
  const h = size + 4;
  const left = clamp(align === "left" ? x : align === "right" ? x - w : x - w / 2, 2, scene.width - w - 2);
  y = clamp(y, h / 2 + 2, scene.height - h / 2 - 2);
  ctx.globalAlpha = 0.88;
  ctx.fillStyle = theme.surface;
  ctx.beginPath();
  ctx.roundRect(left, y - h / 2, w, h, 4);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = color;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(text, left + 4, y + 0.5);
}

/**
 * Cells of a barcode, batched by colour. `read(pos)` says how strongly to
 * draw each one (1: read, lower: not read yet), `?` as a pale tile.
 */
function drawCells(
  scene: Scene,
  code: string,
  positions: Iterable<number>,
  place: (pos: number) => [number, number],
  w: number,
  h: number,
  alphaOf: (pos: number) => number,
) {
  const { ctx, theme } = scene;
  const gap = w >= 6 && h >= 6 ? 1 : 0;
  const groups = new Map<string, number[]>();
  for (const pos of positions) {
    const key = `${code[pos]}|${alphaOf(pos).toFixed(2)}`;
    let group = groups.get(key);
    if (!group) groups.set(key, (group = []));
    group.push(pos);
  }
  for (const [key, group] of groups) {
    const [color, alpha] = key.split("|") as [string, string];
    const a = Number(alpha);
    if (a <= 0) continue;
    ctx.globalAlpha = a;
    ctx.fillStyle = color === UNKNOWN ? theme.gridDot : COLORS[color] ?? theme.muted;
    ctx.beginPath();
    for (const pos of group) {
      const [x, y] = place(pos);
      ctx.rect(x + gap / 2, y + gap / 2, Math.max(0.5, w - gap), Math.max(0.5, h - gap));
    }
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Letters on big cells.
  if (w >= 15 && h >= 15) {
    ctx.font = `${Math.round(Math.min(w, h) * 0.45)}px ${theme.font}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const pos of positions) {
      const a = alphaOf(pos);
      if (a <= 0) continue;
      const [x, y] = place(pos);
      const c = code[pos]!;
      ctx.globalAlpha = c === UNKNOWN ? 0.7 * a : 0.95 * a;
      ctx.fillStyle = c === UNKNOWN ? theme.muted : "#ffffff";
      ctx.fillText(c, x + w / 2, y + h / 2 + 1);
    }
    ctx.globalAlpha = 1;
  }
}

function* range(from: number, to: number) {
  for (let i = from; i < to; i++) yield i;
}

function ring(scene: Scene, f: Fold, pos: number, color: string, width = 2) {
  if (!visible(f, pos)) return;
  const { ctx } = scene;
  const pad = Math.min(3, f.cw * 0.15);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.roundRect(cellX(f, pos) - pad, cellY(f, pos) - pad, Math.max(2, f.cw + 2 * pad), f.ch + 2 * pad, 3);
  ctx.stroke();
}

/** What the fold of the current try shows. */
interface FoldView {
  run: Run;
  tr?: Try;
  k: number;
  step?: Step;
  inTail: boolean;
  /** Passes of the full check whose effect shows (slots filled, cells read). */
  passes: number;
}

function foldView(scene: Scene, scan: ScanState): FoldView | undefined {
  const { model } = scene;
  const beat = scan.beat;
  if (!beat || beat.kind === "read") return undefined;
  const run = model.runs[beat.run]!;
  if (beat.kind === "unchecked") return { run, k: run.code.length, inTail: true, passes: 0 };
  const tr = run.tries[beat.tryIndex]!;
  const step = stepAt(model, beat, scan.stepsDone);
  let passes = 0;
  if (scan.inTail || step?.kind === "reset") passes = tr.reads;
  else if (step?.kind === "pass") passes = step.pass + (step.frac > 0.35 ? 1 : 0);
  return { run, tr, k: tr.k, step, inTail: scan.inTail, passes };
}

/** The reference's screen is running (or rejected this `k`): no slots, pairs `k` apart. */
const isScreening = (view: FoldView) => view.step?.kind === "screen" || (view.inTail && view.tr?.screenClash !== undefined);

/** Positions before this one have been read by the full check (Joel's part 2: up to its last known one read). */
function readUpTo(scene: Scene, view: FoldView): number {
  const known = scene.model.known;
  const n = view.run.code.length;
  if (view.passes >= (view.tr?.reads ?? 0)) return n;
  return known ? (view.passes > 0 ? known[view.passes - 1]! + 1 : 0) : view.passes;
}

/** How strongly to draw each position: read, not read yet, or a `?` Joel's part 2 never reads. */
function alphaOfPos(scene: Scene, view: FoldView): (pos: number) => number {
  const code = view.run.code;
  const known = scene.model.known;
  const screening = isScreening(view);
  const upTo = readUpTo(scene, view);
  return (pos) => {
    if (known && code[pos] === UNKNOWN) return 0.3;
    if (screening || !view.tr) return 0.75;
    return pos < upTo ? 1 : 0.3;
  };
}

/** The files that work out the slot before looking at the colour (so a `?` still lands in one). */
const slotBeforeCheck = (variant: string) => variant === "" || variant === "arnau";

const textWidth = (scene: Scene, text: string, size: number) => {
  scene.ctx.font = `${size}px ${scene.theme.font}`;
  return scene.ctx.measureText(text).width + 8;
};

/** Two labels on one line, over the span `x0`–`x1`; outside it, on either side, when they don't both fit. */
function pairLabels(scene: Scene, y: number, x0: number, x1: number, left: [string, string], right?: [string, string]) {
  const lw = textWidth(scene, left[0], 11);
  const rw = right ? textWidth(scene, right[0], 10) : 0;
  const inside = x1 - x0 >= lw + rw + 12;
  drawLabel(scene, left[0], inside ? x0 : x0 - 6, y, inside ? "left" : "right", left[1], 11);
  if (right) drawLabel(scene, right[0], inside ? x1 : x1 + 6, y, inside ? "right" : "left", right[1]);
}

/** Where the slots row sits above a fold. */
const slotRow = (f: Fold) => ({ y: f.y0 - SLOT_ROOM + 16, h: clamp(Math.min(f.cw, 18), 6, 18) });

/** The fold of the current try: the tape, the slots, the cells, the cursor and the verdict. */
function drawFold(scene: Scene, view: FoldView) {
  const { ctx, theme, names, detail } = scene;
  const { run, tr, k, step } = view;
  const code = run.code;
  const n = code.length;
  if (n === 0) return;

  const clash = tr?.screenClash ?? tr?.clash;
  const focus = view.inTail && clash ? clash.at : step && step.pos >= 0 ? step.pos + (step.kind === "screen" ? k : 0) : 0;
  const f = foldOf(scene.fold, n, k, Math.floor(focus / k));
  const firstPos = f.firstRow * k;
  const lastPos = Math.min(n, (f.firstRow + f.rows) * k);
  const screening = isScreening(view);

  // The clash's column, as a band behind it.
  if (view.inTail && clash) {
    ctx.fillStyle = theme.inkTint;
    ctx.fillRect(cellX(f, clash.at) - 2, f.y0 - 4, f.cw + 4, f.rows * f.ch + 8);
  }

  drawCells(scene, code, range(firstPos, lastPos), (pos) => [cellX(f, pos), cellY(f, pos)], f.cw, f.ch, alphaOfPos(scene, view));

  // Frame and the rows scrolled out of view.
  ctx.strokeStyle = theme.border;
  ctx.lineWidth = 1;
  ctx.strokeRect(f.x0 - 0.5, f.y0 - 0.5, k * f.cw + 1, f.rows * f.ch + 1);
  if (f.firstRow > 0) drawLabel(scene, `↑ ${fmt(f.firstRow)} rows`, f.x0 + k * f.cw + 6, f.y0 + 6, "left", theme.muted);
  if (f.firstRow + f.rows < f.totalRows) drawLabel(scene, `↓ ${fmt(f.totalRows - f.firstRow - f.rows)} rows`, f.x0 + k * f.cw + 6, f.y0 + f.rows * f.ch - 6, "left", theme.muted);

  drawSlots(scene, view, f, screening);
  drawTape(scene, view, f);
  if (detail && tr) drawRowRoles(scene, view, f, screening);

  if (!tr) {
    drawLabel(scene, `nothing shorter fits: ${fmt(n)} returned without a check`, f.x0 + (k * f.cw) / 2, f.y0 + f.rows * f.ch + 14, "center", theme.text, 11);
    return;
  }

  // The cursor.
  if (step && step.kind === "screen") {
    const a = step.pos;
    const b = a + k;
    const hot = tr.screenClash && tr.screenClash.first === a;
    ring(scene, f, a, hot && step.frac > 0.5 ? theme.text : theme.accent);
    ring(scene, f, b, hot && step.frac > 0.5 ? theme.text : theme.accent);
    if (visible(f, a) && visible(f, b)) {
      ctx.strokeStyle = theme.accent;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(cellX(f, a) + f.cw / 2, cellY(f, a) + f.ch);
      ctx.lineTo(cellX(f, b) + f.cw / 2, cellY(f, b));
      ctx.stroke();
    }
  } else if (step && step.kind === "pass") {
    ring(scene, f, step.pos, theme.accent);
  }

  if (!view.inTail) return;
  const below = f.y0 + f.rows * f.ch + 16;
  if (clash) {
    ring(scene, f, clash.first, theme.text, 2.5);
    ring(scene, f, clash.at, theme.text, 2.5);
    if (!visible(f, clash.first)) drawLabel(scene, `↑ ${code[clash.first]} at ${names.i} ${fmt(iOf(scene, view, clash.first))}`, cellX(f, clash.at) + f.cw / 2, f.y0 - 8, "center", theme.text);
    const text = tr.screenClash
      ? `${code[clash.first]} ≠ ${code[clash.at]}, ${k} apart: ${names.k} ${k} out after ${fmt(tr.screen)} pairs`
      : `${code[clash.first]} ≠ ${code[clash.at]}: ${names.k} ${k} clashes after ${fmt(tr.reads)} passes`;
    drawLabel(scene, text, cellX(f, clash.at) + f.cw / 2, below, "center", theme.text, 11);
  } else if (tr.fits) {
    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = 2;
    ctx.strokeRect(f.x0 - 3, f.y0 - 3, k * f.cw + 6, f.rows * f.ch + 6);
    const text = k === n ? `${names.k} = ${names.code}.length: one row, so it always fits` : `every column has one colour: ${names.k} ${k} fits`;
    drawLabel(scene, text, f.x0 + (k * f.cw) / 2, below, "center", theme.accent, 11);
  }
}

/**
 * What the fold's rows do, left of them: row 0 only fills slots (nothing is
 * there to compare with yet), the rows below compare. During the reference's
 * screen, each cell is compared with the one below it.
 */
function drawRowRoles(scene: Scene, view: FoldView, f: Fold, screening: boolean) {
  const { theme } = scene;
  if (f.firstRow > 0) return;
  const room = f.x0 - scene.fold.x - 10;
  const rowOf = view.step && view.step.pos >= 0 ? Math.floor(view.step.pos / f.k) : -1;
  const at = (row: number, text: string, active: boolean) => {
    if (row >= f.rows || textWidth(scene, text, 10) > room) return;
    // Short rows: the second label keeps clear of the first.
    const y = Math.max(f.y0 + (row + 0.5) * f.ch, f.y0 + f.ch / 2 + 15 * row);
    drawLabel(scene, text, f.x0 - 8, y, "right", active ? theme.accent : theme.muted);
  };
  if (screening) {
    at(0, "each cell vs the one below", true);
    return;
  }
  at(0, "row 0: only fills slots", rowOf === 0);
  if (f.totalRows > 1) at(1, "rows 1+: compare", rowOf >= 1);
}

/** The slots above the fold, as the file holds them, filled as it fills them. */
function drawSlots(scene: Scene, view: FoldView, f: Fold, screening: boolean) {
  const { ctx, theme, names, model, detail } = scene;
  const { run, tr, k } = view;
  const { y, h } = slotRow(f);
  const x1 = f.x0 + k * f.cw;
  const left: [string, string] = [`${names.k} = ${fmt(k)}`, theme.accent];
  if (!tr) {
    pairLabels(scene, y - 9, f.x0, x1, left);
    return;
  }
  if (screening) {
    pairLabels(scene, y - 9, f.x0, x1, left, ["clashesWithNeighbour: no slots yet", theme.muted]);
    return;
  }
  const variant = model.variant;
  const slots = slotsAfter(run.code, k, view.passes, model.known);
  const resetting = view.step?.kind === "reset";
  const alpha = Math.round((1 - (resetting ? view.step!.frac : 0)) * 20) / 20;
  const filled = slots.flatMap((c, s) => (c === UNKNOWN ? [] : [s]));

  ctx.strokeStyle = theme.border;
  ctx.lineWidth = 1;
  if (variant === "") {
    // A Map: no slot exists until it's set; only a dashed line where its keys can go.
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(f.x0, y + h + 0.5);
    ctx.lineTo(x1, y + h + 0.5);
    ctx.stroke();
    ctx.setLineDash([]);
  } else {
    // An array: every slot is there from the start, holding the file's "empty" value.
    ctx.beginPath();
    if (f.cw >= 4) for (let s = 0; s < k; s++) ctx.rect(f.x0 + s * f.cw + 0.5, y + 0.5, f.cw - 1, h - 1);
    else ctx.rect(f.x0 - 0.5, y - 0.5, k * f.cw + 1, h + 1);
    ctx.stroke();
    if (f.cw >= 12 && h >= 12) {
      const empty = variant === "arnau" ? "?" : "0";
      ctx.font = `${Math.round(h * 0.55)}px ${theme.font}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = theme.muted;
      ctx.globalAlpha = 0.7;
      for (let s = 0; s < k; s++) if (slots[s] === UNKNOWN || alpha < 1) ctx.fillText(empty, f.x0 + (s + 0.5) * f.cw, y + h / 2 + 1);
      ctx.globalAlpha = 1;
    }
  }
  drawCells(scene, slots.join(""), filled, (s) => [f.x0 + s * f.cw, y], f.cw, h, () => alpha);

  // The slot the cursor lands in.
  const step = view.step;
  if (step?.kind === "pass" && (run.code[step.pos] !== UNKNOWN || slotBeforeCheck(variant))) {
    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = 2;
    const pad = Math.min(3, f.cw * 0.15);
    ctx.strokeRect(f.x0 + (step.pos % k) * f.cw - pad, y - pad, Math.max(2, f.cw + 2 * pad), h + 2 * pad);
  }

  let title = `${names.slots}: ${names.slotsKind}`;
  if (variant === "") title += ` · size ${filled.length}`;
  if (resetting) title = `${names.slots}[idx] = 0 for each idx in modifiedInThisRound`;
  pairLabels(scene, y - 9, f.x0, x1, left, [title, theme.muted]);

  // Joel's part 2: the slots it filled this round, in order, to reset afterwards.
  if (model.known && detail && !resetting) {
    const order = slotFillOrder(run.code, k, view.passes, model.known);
    const shown = order.slice(0, 10).join(", ") + (order.length > 10 ? ", …" : "");
    drawLabel(scene, `modifiedInThisRound [${shown}]`, x1 + 8, y + h / 2, "left", theme.muted);
  }
}

/** A ring around a tape cell. */
function tapeRing(scene: Scene, s: Strip, idx: number, color: string, width = 2) {
  if (!inStrip(s, idx)) return;
  const { ctx } = scene;
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.roundRect(stripX(s, idx) - 2, s.y - 2, s.cell + 4, s.h + 4, 3);
  ctx.stroke();
}

/** A tape's cells, frame and title; the title gives way to the cursor's label when they'd overlap. */
function drawStrip(scene: Scene, s: Strip, colorOf: (idx: number) => string, alphaOf: (idx: number) => number, title: string, cursor?: { idx: number; label: string }) {
  const { ctx, theme } = scene;
  const text = Array.from({ length: s.count }, (_, j) => colorOf(s.first + j)).join("");
  drawCells(scene, text, range(0, s.count), (j) => [s.x0 + j * s.cell, s.y], s.cell, s.h, (j) => alphaOf(s.first + j));
  ctx.strokeStyle = theme.border;
  ctx.lineWidth = 1;
  ctx.strokeRect(s.x0 - 0.5, s.y - 0.5, s.count * s.cell + 1, s.h + 1);
  // Scrolled: how much is out of view on each side.
  if (s.first > 0) drawLabel(scene, `‹ ${fmt(s.first)}`, s.x0 + 2, s.y + s.h / 2, "left", theme.muted, 9);
  if (s.first + s.count < s.n) drawLabel(scene, `${fmt(s.n - s.first - s.count)} ›`, s.x0 + s.count * s.cell - 2, s.y + s.h / 2, "right", theme.muted, 9);

  const titleW = textWidth(scene, title, 10);
  let cursorLeft = Infinity;
  if (cursor && inStrip(s, cursor.idx)) {
    const cx = stripX(s, cursor.idx) + s.cell / 2;
    cursorLeft = cx - textWidth(scene, cursor.label, 10) / 2;
    drawLabel(scene, cursor.label, cx, s.y - 9, "center", theme.accent);
  }
  if (s.x0 + titleW + 6 < cursorLeft) drawLabel(scene, title, s.x0, s.y - 9, "left", theme.muted);
}

/**
 * The barcode as the loop reads it, with its cursor, and the line from the
 * cursor to the slot `i % k` it lands in. Joel's part 2 walks the second tape
 * (`knownIndices`): its cursor is there, linked up to the barcode.
 */
function drawTape(scene: Scene, view: FoldView, f: Fold) {
  const { ctx, theme, model, names, detail } = scene;
  const { run, tr, k, step } = view;
  const code = run.code;
  const n = code.length;
  const known = model.known;
  const clash = view.inTail ? tr?.screenClash ?? tr?.clash : undefined;
  const pos = step && step.pos >= 0 ? step.pos : clash ? clash.at : -1;
  const focus = step?.kind === "screen" ? step.pos + k / 2 : pos >= 0 ? pos : 0;
  const s = stripOf(scene.tape, n, focus);
  const alphaOf = alphaOfPos(scene, view);
  const title = model.part === 1 ? names.code : `${names.code} · ${fmt(n)} colours`;
  const label = step?.kind === "pass" ? `${names.i} ${fmt(iOf(scene, view, pos))}${code[pos] === UNKNOWN ? " · ?" : ""}` : undefined;
  drawStrip(scene, s, (idx) => code[idx]!, alphaOf, title, label ? { idx: pos, label } : undefined);

  // Joel's part 2: the known colours its loop walks, with the cursor on `i` while it reads them.
  let ks: Strip | undefined;
  if (known && scene.knownTape && tr) {
    const j = step?.kind === "pass" ? step.pass : Math.max(0, view.passes - 1);
    ks = stripOf(scene.knownTape, known.length, j);
    drawStrip(
      scene,
      ks,
      (idx) => code[known[idx]!]!,
      (idx) => (idx < view.passes ? 1 : 0.45),
      `knownIndices / knownValues · ${fmt(known.length)} of ${fmt(n)}`,
      step?.kind === "pass" ? { idx: j, label: `i ${fmt(j)}` } : undefined,
    );
  }

  if (!tr) return;
  const slot = slotRow(f);

  if (step?.kind === "screen") {
    const a = step.pos;
    const b = a + k;
    tapeRing(scene, s, a, theme.accent);
    tapeRing(scene, s, b, theme.accent);
    // A bracket under the tape: the pair is `k` apart.
    if (inStrip(s, a) && inStrip(s, b)) {
      const xa = stripX(s, a) + s.cell / 2;
      const xb = stripX(s, b) + s.cell / 2;
      const y = s.y + s.h + 3;
      ctx.strokeStyle = theme.accent;
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(xa, y);
      ctx.lineTo(xa, y + 6);
      ctx.lineTo(xb, y + 6);
      ctx.lineTo(xb, y);
      ctx.stroke();
      if (detail) drawLabel(scene, `${names.i} ${fmt(iOf(scene, view, a))} vs ${names.i} + ${names.k} ${fmt(iOf(scene, view, b))}`, (xa + xb) / 2, y + 16, "center", theme.accent);
    }
    return;
  }

  if (clash && inStrip(s, clash.first)) tapeRing(scene, s, clash.first, theme.text, 2.5);
  if (clash && inStrip(s, clash.at)) tapeRing(scene, s, clash.at, theme.text, 2.5);
  if (step?.kind !== "pass") return;
  tapeRing(scene, s, pos, theme.accent);

  // Where the line to the slot starts: the barcode, or Joel's `knownIndices` tape.
  let fromX = stripX(s, pos) + s.cell / 2;
  let fromY = s.y + s.h;
  let ok = inStrip(s, pos);
  if (ks) {
    tapeRing(scene, ks, step.pass, theme.accent);
    // `originalPos = indices[i]`: up from the known colour to where it sits in the barcode.
    if (inStrip(ks, step.pass) && ok) {
      ctx.strokeStyle = theme.accent;
      ctx.globalAlpha = 0.6;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(stripX(ks, step.pass) + ks.cell / 2, ks.y - 2);
      ctx.lineTo(fromX, s.y + s.h + 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    fromX = stripX(ks, step.pass) + ks.cell / 2;
    fromY = ks.y + ks.h;
    ok = inStrip(ks, step.pass);
  }

  // The line from the cursor to its slot, and the file's own expression for it.
  if (!ok || !detail) return;
  if (code[pos] === UNKNOWN && !slotBeforeCheck(model.variant)) return;
  const slotIdx = pos % k;
  const toX = f.x0 + (slotIdx + 0.5) * f.cw;
  ctx.strokeStyle = theme.accent;
  ctx.globalAlpha = 0.7;
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.moveTo(fromX, fromY + 2);
  ctx.lineTo(toX, slot.y - 4);
  ctx.stroke();
  ctx.globalAlpha = 1;
  drawLabel(scene, `${names.slotExpr} = ${slotIdx}`, fromX + 6, fromY + 11, "left", theme.accent);
}

/** Joel's part 2 before any `patternLength`: the barcode read once, its known colours copied to the second tape. */
function drawRead(scene: Scene, stepsDone: number) {
  const { model, theme, ctx } = scene;
  const code = model.runs[0]!.code;
  const known = model.known!;
  const n = code.length;
  const done = Math.min(n, Math.floor(stepsDone));
  const s = stripOf(scene.tape, n, done);
  drawStrip(scene, s, (idx) => code[idx]!, (idx) => (idx < done ? (code[idx] === UNKNOWN ? 0.25 : 1) : 0.55), `barcode · ${fmt(n)} colours`, done < n ? { idx: done, label: `charIndex ${fmt(done)}` } : undefined);
  if (done < n) tapeRing(scene, s, done, theme.accent);

  const kept = lastAtOrBeforeInt(known, done - 1) + 1;
  if (scene.knownTape) {
    const ks = stripOf(scene.knownTape, known.length, kept);
    drawStrip(scene, ks, (j) => code[known[j]!]!, (j) => (j < kept ? 1 : 0), `knownIndices / knownValues · knownCount ${fmt(kept)}`);
    // The colour just copied, linked to where it came from.
    const last = kept - 1;
    if (last >= 0 && known[last] === done - 1 && inStrip(ks, last) && inStrip(s, done - 1)) {
      tapeRing(scene, ks, last, theme.accent);
      ctx.strokeStyle = theme.accent;
      ctx.globalAlpha = 0.6;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(stripX(s, done - 1) + s.cell / 2, s.y + s.h + 2);
      ctx.lineTo(stripX(ks, last) + ks.cell / 2, ks.y - 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }
  const area = scene.fold;
  drawLabel(scene, `the ? are left out: every patternLength will read ${fmt(known.length)} colours, not ${fmt(n)}`, area.x + area.w / 2, area.y + 20, "center", theme.text, 11);
}

/**
 * The loop's `i` for a position of the barcode: the reference's part 1 reads
 * each line in place, so its `i` is the offset in the whole text.
 */
function iOf(scene: Scene, view: { run: Run }, pos: number): number {
  if (scene.model.part !== 1 || scene.model.variant !== "reference") return pos;
  return scene.offsets[scene.model.runs.indexOf(view.run)]! + pos;
}

function lastAtOrBeforeInt(sorted: Int32Array, value: number): number {
  let lo = 0;
  let hi = sorted.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (sorted[mid]! <= value) lo = mid + 1;
    else hi = mid;
  }
  return lo - 1;
}

/** Part 1: the barcodes, the current one highlighted, each with its answer once found. */
function drawList(scene: Scene, t: number, current: number) {
  const { ctx, theme, model, schedule, list } = scene;
  if (!list) return;
  const runs = model.runs;
  const longest = Math.max(1, ...runs.slice(0, 400).map((r) => r.code.length));
  const answerW = 40;
  const cell = clamp((list.w - answerW) / longest, 3, 18);
  const rowH = cell + Math.max(2, Math.min(8, cell * 0.4));
  const fit = Math.max(1, Math.floor(list.h / rowH));
  const first = clamp(current - Math.floor(fit / 2), 0, Math.max(0, runs.length - fit));

  for (let r = first; r < Math.min(runs.length, first + fit); r++) {
    const run = runs[r]!;
    const y = list.y + (r - first) * rowH;
    if (r === current) {
      ctx.fillStyle = theme.inkTint;
      ctx.fillRect(list.x - 4, y - 2, list.w + 8, cell + 4);
    }
    const done = t >= schedule.runEnds[r]!;
    drawCells(scene, run.code, range(0, run.code.length), (pos) => [list.x + pos * cell, y], cell, cell, () => (r <= current || done ? 1 : 0.4));
    if (done) {
      ctx.fillStyle = theme.accent;
      ctx.font = `${Math.round(clamp(cell * 0.8, 9, 13))}px ${theme.font}`;
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";
      ctx.fillText(`→ ${run.answer}`, list.x + list.w, y + cell / 2 + 0.5);
    }
  }
  if (first > 0) drawLabel(scene, `↑ ${fmt(first)} more`, list.x + list.w, list.y - 10, "right", theme.muted);
}

/** Part 2: a bar per `k` tried, as tall as the passes its loops made (the reference's screen paler, below). */
function drawChart(scene: Scene, t: number, view: FoldView | undefined, scan: ScanState) {
  const { ctx, theme, model, schedule, names, chart, chartMax } = scene;
  if (!chart) return;
  const run = model.runs[0]!;
  const tries = run.tries;
  const slots = Math.max(1, tries.length + (run.unchecked ? 1 : 0));
  const bw = chart.w / slots;

  // Which tries are done, and how far the current one is.
  let doneTries = tries.length;
  let partial = 0;
  if (t < schedule.scanEnd) {
    const beat = scan.beat;
    doneTries = beat && beat.kind === "try" ? beat.tryIndex : beat && beat.kind === "unchecked" ? tries.length : 0;
    partial = beat && beat.kind === "try" ? Math.floor(scan.stepsDone) : 0;
  }

  // Axis.
  ctx.strokeStyle = theme.border;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(chart.x, chart.y);
  ctx.lineTo(chart.x, chart.y + chart.h);
  ctx.lineTo(chart.x + chart.w, chart.y + chart.h);
  ctx.stroke();
  ctx.fillStyle = theme.muted;
  ctx.font = `10px ${theme.font}`;
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  ctx.fillText(fmt(chartMax), chart.x - 4, chart.y + 4);
  ctx.fillText("0", chart.x - 4, chart.y + chart.h);

  // Bars past the top (the full scan of the `k` that fits) are cut there, with their height.
  const yOf = (v: number) => chart.y + chart.h - Math.min(1, v / chartMax) * chart.h;
  drawGuide(scene, chart, slots, chartMax, names.k);
  const cost = scene.cost;
  let sum = 0;
  const bar = (i: number, from: number, to: number, color: string, alpha: number) => {
    if (to <= from) return;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.fillRect(chart.x + i * bw, yOf(to), Math.max(0.6, bw - (bw > 3 ? 1 : 0)), yOf(from) - yOf(to));
  };
  for (let i = 0; i < Math.min(tries.length, doneTries + 1); i++) {
    const tr = tries[i]!;
    const full = cost[i]!;
    const steps = i < doneTries ? full : partial >= tr.screen + tr.reads ? full : clamp(partial, 0, full);
    sum += steps;
    const screen = Math.min(steps, tr.screen);
    bar(i, 0, screen, theme.inkSoft, 1);
    bar(i, screen, steps, tr.fits ? theme.accent : theme.muted, tr.fits ? 1 : 0.75);
    if (steps > chartMax) drawLabel(scene, `${fmt(steps)} ↑`, chart.x + (i + 0.5) * bw, chart.y + 8, "right", theme.accent);
  }
  ctx.globalAlpha = 1;

  const what = model.known
    ? `passes over known colours, and the reset, per ${names.k}`
    : model.variant === "reference"
      ? `passes per ${names.k} (screen paler, then the full check)`
      : `passes of ${names.i} per ${names.k}`;
  drawLabel(scene, what, chart.x + 4, chart.y - 8, "left", theme.muted);
  drawLabel(scene, `Σ ${fmt(sum)}`, chart.x + chart.w, chart.y - 8, "right", theme.accent, 11);
  if (view?.k !== undefined && t < schedule.scanEnd) {
    const i = Math.min(slots - 1, doneTries);
    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(chart.x + (i + 0.5) * bw, chart.y + chart.h);
    ctx.lineTo(chart.x + (i + 0.5) * bw, chart.y + chart.h + 5);
    ctx.stroke();
  }
}

/**
 * The line `passes = k` across a chart of one bar per `k` (from 1): a file
 * that fills the slots first can't clash before about `k` passes, so its bars
 * stay above it.
 */
function drawGuide(scene: { ctx: CanvasRenderingContext2D; theme: Theme }, chart: Rect, slots: number, max: number, k: string, label = true) {
  const { ctx, theme } = scene;
  const bw = chart.w / slots;
  const end = Math.min(slots, max);
  if (end < 1) return;
  const x0 = chart.x + 0.5 * bw;
  const x1 = chart.x + (end - 0.5) * bw;
  const yOf = (v: number) => chart.y + chart.h - Math.min(1, v / max) * chart.h;
  ctx.strokeStyle = theme.muted;
  ctx.globalAlpha = 0.6;
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(x0, yOf(1));
  ctx.lineTo(x1, yOf(end));
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;
  if (!label) return;
  ctx.font = `10px ${theme.font}`;
  ctx.fillStyle = theme.muted;
  ctx.textAlign = "left";
  // Under the line's end, clear of the labels above the chart.
  ctx.textAlign = "right";
  ctx.textBaseline = "top";
  ctx.fillText(`passes = ${k}`, x1, yOf(end) + 4);
}

/** The total box: part 1's running sum, part 2's answer at the end. */
function drawBox(scene: Scene, t: number) {
  const { ctx, theme, model, schedule, names } = scene;
  let box = scene.box;
  let value: number | undefined;
  let bump = 0;
  if (model.part === 1) {
    const done = lastAtOrBefore(schedule.runEnds, t) + 1;
    value = 0;
    for (let r = 0; r < done; r++) value += model.runs[r]!.answer;
    if (done > 0) bump = clamp(1 - (t - schedule.runEnds[done - 1]!) / 0.3, 0, 1);
  } else if (t >= schedule.scanEnd) {
    value = model.total;
    bump = clamp(1 - (t - schedule.scanEnd) / 0.4, 0, 1);
  }
  if (value === undefined) return;
  const final = t >= schedule.answerAt;
  const appear = model.part === 2 ? ease(clamp((t - schedule.scanEnd) / REVEAL, 0, 1)) : 1;
  // As wide as the final text needs.
  ctx.font = `700 20px ${theme.font}`;
  const w = Math.max(box.w, ctx.measureText(`${names.total} = ${fmt(model.total)}`).width + 48);
  box = { ...box, x: box.x + box.w / 2 - w / 2, w };
  const cx = box.x + box.w / 2;
  const cy = box.y + box.h / 2;
  ctx.save();
  ctx.globalAlpha = appear;
  ctx.translate(cx, cy);
  const scale = (0.9 + 0.1 * appear) * (1 + 0.06 * bump);
  ctx.scale(scale, scale);
  ctx.translate(-cx, -cy);
  ctx.beginPath();
  ctx.roundRect(box.x, box.y, box.w, box.h, 10);
  ctx.fillStyle = theme.surface;
  ctx.fill();
  ctx.strokeStyle = final || bump > 0 ? theme.accent : theme.border;
  ctx.lineWidth = final ? 2 : 1 + bump;
  ctx.stroke();
  ctx.fillStyle = theme.accent;
  ctx.font = `700 20px ${theme.font}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(`${names.total} = ${fmt(value)}`, cx, cy + 1);
  ctx.restore();
}

function drawHud(scene: Scene, scan: ScanState, view: FoldView | undefined) {
  const { ctx, theme, model, names } = scene;
  ctx.textBaseline = "middle";
  ctx.font = `11px ${theme.font}`;
  ctx.fillStyle = theme.muted;
  ctx.textAlign = "left";
  const parts: string[] = [];
  if (model.part === 1) parts.push(`BARCODE ${fmt(clamp((scan.beat?.run ?? model.runs.length - 1) + 1, 1, model.runs.length))} / ${fmt(model.runs.length)}`);
  else parts.push(`${fmt(model.runs[0]!.code.length)} COLOURS`);
  if (view) parts.push(`${names.k.toUpperCase()} ${fmt(view.k)}`);
  if (scan.beat?.kind === "read") parts.push("READING");
  ctx.fillText(parts.join(" · "), PAD, HUD_Y);
}

function draw(scene: Scene, t: number) {
  const { ctx, width, height, model } = scene;
  const scan = scanAt(scene.schedule, t);
  const view = foldView(scene, scan);
  ctx.clearRect(0, 0, width, height);
  drawHud(scene, scan, view);
  const current = scan.beat?.run ?? (t < START ? 0 : model.runs.length - 1);
  if (model.part === 1) drawList(scene, t, current);
  if (scan.beat?.kind === "read") drawRead(scene, scan.stepsDone);
  else if (view) drawFold(scene, view);
  else if (t >= scene.schedule.scanEnd) {
    // The answer's fold stays on screen.
    const run = model.runs.at(-1)!;
    const last = run.tries.at(-1);
    if (last) drawFold(scene, { run, tr: last, k: last.k, inTail: true, passes: last.reads });
    else if (run.unchecked) drawFold(scene, { run, k: run.code.length, inTail: true, passes: 0 });
  }
  if (model.part === 2) drawChart(scene, t, view, scan);
  drawBox(scene, t);
  scene.status(statusAt(scene, t, scan, view));
}

function statusAt(scene: Scene, t: number, scan: ScanState, view: FoldView | undefined): string {
  const { model, schedule, names } = scene;
  if (t >= schedule.scanEnd) return `Answer: ${fmt(model.total)}`;
  const bits: string[] = [];
  if (model.part === 1) bits.push(`Barcode ${fmt((scan.beat?.run ?? 0) + 1)} / ${fmt(model.runs.length)}`);
  if (scan.beat?.kind === "read") bits.push("reading the known colours");
  if (view) bits.push(`${names.k} ${fmt(view.k)}`);
  if (view?.step && view.step.pos >= 0) bits.push(`${names.i} ${fmt(iOf(scene, view, view.step.pos))}`);
  if (model.part === 1) {
    const done = lastAtOrBefore(schedule.runEnds, t) + 1;
    let sum = 0;
    for (let r = 0; r < done; r++) sum += model.runs[r]!.answer;
    bits.push(`${names.total} ${fmt(sum)}`);
  }
  return bits.join(" · ");
}

// --- player chapters and code trace ------------------------------------------

function chapters(model: Day4Model, schedule: Schedule, detail: boolean): Chapter[] {
  const out: Chapter[] = [];
  if (model.part === 1 && detail) {
    model.runs.forEach((run, r) => {
      const start = r === 0 ? 0 : schedule.runEnds[r - 1]!;
      out.push({ label: run.code || "(empty)", start });
    });
  } else if (model.part === 1) {
    out.push({ label: "Barcodes", start: 0 });
  } else {
    const firstTry = schedule.beats.find((b) => b.kind !== "read");
    if (model.known) out.push({ label: "knownIndices", start: 0 });
    if (firstTry) out.push({ label: "Search", start: model.known ? firstTry.start : 0 });
    const last = schedule.beats.at(-1);
    if (last && last !== firstTry) out.push({ label: last.kind === "unchecked" ? "Length" : "Fits", start: last.start });
  }
  out.push({ label: "Answer", start: schedule.scanEnd });
  return out;
}

/** The slots as the code holds them, for the trace: `visited` is a Map, the others arrays. */
function slotsText(scene: Scene, slots: string[]): string {
  const shown = slots.slice(0, 16);
  const more = slots.length > 16 ? "…" : "";
  if (scene.model.variant === "") {
    const entries = shown.flatMap((c, s) => (c === UNKNOWN ? [] : [`${s}→${c}`]));
    return `{${entries.join(", ")}${more}}`;
  }
  const empty = scene.model.variant === "arnau" ? "?" : scene.model.variant === "reference" ? "0" : "\\0";
  return `[${shown.map((c) => (c === UNKNOWN ? empty : c)).join(" ")}${more}]`;
}

function trace(scene: Scene, t: number): Trace {
  const { model, schedule, names, code, detail } = scene;
  const sumUpTo = (done: number) => {
    let sum = 0;
    for (let r = 0; r < done; r++) sum += model.runs[r]!.answer;
    return sum;
  };
  if (t >= schedule.scanEnd) return { line: code.end, vars: { [names.total]: model.total } };
  const scan = scanAt(schedule, t);
  const beat = scan.beat;
  if (!beat) return { line: code.start, vars: {} };
  const total = model.part === 1 ? { [names.total]: sumUpTo(beat.run) } : {};

  if (beat.kind === "read") {
    const pos = Math.min(Math.floor(scan.stepsDone), model.runs[0]!.code.length - 1);
    const c = model.runs[0]!.code[pos]!;
    const knownCount = model.known ? lastAtOrBeforeInt(model.known, pos - 1) + 1 : 0;
    return { line: c === UNKNOWN ? code.readSkip! : code.readKnown!, vars: { charIndex: pos, currentChar: c, knownCount } };
  }

  const run = model.runs[beat.run]!;
  const at = model.part === 1 ? { [names.code]: run.code } : {};
  if (beat.kind === "unchecked") return { line: code.unchecked!, vars: { ...at, [`${names.code}.length`]: run.code.length, ...total } };

  const tr = run.tries[beat.tryIndex]!;
  const kv = { [names.k]: tr.k };
  const step = stepAt(model, beat, scan.stepsDone);
  if (scan.inTail) {
    if (tr.fits) return { line: code.fits, vars: { ...at, ...kv, ...total } };
    const clash = tr.screenClash ?? tr.clash!;
    if (tr.screenClash) return { line: code.screen!, vars: { ...at, ...kv, i: iOf(scene, { run }, clash.first), a: run.code[clash.first]!, b: run.code[clash.at]! } };
    const slot = clash.at % tr.k;
    return { line: code.clash, vars: { ...at, ...kv, [names.i]: iOf(scene, { run }, clash.at), [names.slot]: slot, ...total } };
  }
  if (!step) return { line: beat.tryIndex === 0 && model.part === 1 && code.run ? code.run : code.loop, vars: { ...at, ...kv, ...total } };
  if (!detail) {
    if (step.kind === "screen") return { line: code.screen!, vars: { ...at, ...kv, i: iOf(scene, { run }, step.pos) } };
    return { line: code.pass, vars: { ...at, ...kv, [names.i]: iOf(scene, { run }, step.pos) } };
  }
  if (step.kind === "screen") return { line: code.screen!, vars: { ...at, ...kv, i: iOf(scene, { run }, step.pos), a: run.code[step.pos]!, b: run.code[step.pos + tr.k]! } };
  if (step.kind === "reset") return { line: code.reset!, vars: { ...kv } };

  // A pass of the full check.
  const pos = step.pos;
  const c = run.code[pos]!;
  const slot = pos % tr.k;
  const before = slotsAfter(run.code, tr.k, step.pass, model.known);
  const vars: Record<string, string | number> = { ...at, ...kv };
  if (model.known) vars.i = step.pass;
  vars[names.i] = iOf(scene, { run }, pos);
  vars[names.slot] = slot;
  vars[names.slots] = slotsText(scene, before);
  if (step.frac < 0.35) return { line: step.pass === 0 && step.frac < 0.2 ? code.init : code.pass, vars };
  if (c === UNKNOWN) return { line: code.unknown!, vars };
  if (before[slot] === UNKNOWN) return { line: code.assign, vars };
  return { line: code.compare, vars };
}

// --- sound -----------------------------------------------------------------------

function soundCues(model: Day4Model, schedule: Schedule, detail: boolean): SoundCue[] {
  const cues: SoundCue[] = [];
  for (const beat of schedule.beats) {
    if (beat.kind === "read") {
      if (detail) for (let s = 0; s < beat.steps; s += 2) cues.push({ at: beat.start + beat.head + s * beat.stepDur, sound: "tick", gain: 0.2, pitch: scaleStep(-1) });
      continue;
    }
    if (beat.kind === "unchecked") {
      cues.push({ at: beat.start, sound: "ding", gain: 0.5 });
      continue;
    }
    const run = model.runs[beat.run]!;
    const tr = run.tries[beat.tryIndex]!;
    cues.push({ at: beat.start, sound: "pop", gain: detail ? 0.35 : 0.2, pitch: scaleStep(tr.k % 5) });
    if (detail) {
      for (let s = 0; s < beat.steps; s++) cues.push({ at: beat.start + beat.head + s * beat.stepDur, sound: "tick", gain: 0.25, pitch: scaleStep(-1) });
    }
    const verdict = beat.start + beat.head + beat.steps * beat.stepDur;
    if (tr.fits) cues.push({ at: verdict, sound: "coin", gain: 0.85, pitch: scaleStep(Math.min(tr.k - 1, 8)) });
    else if (detail) cues.push({ at: verdict, sound: "tick", gain: 0.5, pitch: scaleStep(-3) });
  }
  cues.push({ at: schedule.scanEnd, sound: "boom" });
  cues.push({ at: schedule.scanEnd, sound: "jackpot", gain: 0.9 });
  return cues.sort((a, b) => a.at - b.at);
}

// --- the race ("All four") -------------------------------------------------------

/** The four files, in the code panel's order. */
const LANES = [
  { variant: "", who: "Aleix" },
  { variant: "arnau", who: "Arnau" },
  { variant: "joel", who: "Joel" },
  { variant: "reference", who: "Reference" },
] as const;

/** What sets each file apart, in its own names. */
function laneNote(part: Part, variant: string): string {
  if (variant === "arnau") return "refs + barcode.every · size <= barcode.length";
  if (variant === "joel") return part === 1 ? "char[] pattern · patternLength <= barcodeLength" : "knownIndices first · one patternTracker, reset";
  if (variant === "reference") return "clashesWithNeighbour, then fitsEverySlot · k < length";
  return "visited = new Map() per k · k < code.length";
}

interface Lane {
  variant: string;
  who: string;
  model: Day4Model;
  names: Names;
  code: Code;
  /** Passes before the search: Joel's part 2 reading `knownIndices`. */
  head: number;
  /** Every try of every run, in order: its run, its index in the run, its passes and the passes done when it ends. */
  runOf: Int32Array;
  tryOf: Int32Array;
  cost: Float64Array;
  ends: Float64Array;
  /** Part 1: the passes each barcode costs, and the passes done when each ends. */
  runCost: Float64Array;
  runEnds: Float64Array;
  total: number;
  /** When it's done. */
  finish: number;
  /** 1 for the least work (ties share it). */
  rank: number;
}

interface Race {
  part: Part;
  lanes: Lane[];
  /** The most passes any file makes: the slowest finishes at `end`. */
  max: number;
  end: number;
  duration: number;
  /** Part 2's charts: one scale for every lane (Aleix's biggest `k` that clashes), and one bar per `k`. */
  chartMax: number;
  slots: number;
  /** Part 1's charts: the most passes any file spends on one barcode. */
  runMax: number;
}

function createRace(text: string, part: Part): Race {
  const lanes: Lane[] = LANES.map(({ variant, who }) => {
    const model = solve(text, part, variant);
    const { head, perTry } = costs(model);
    const runOf: number[] = [];
    const tryOf: number[] = [];
    const cost: number[] = [];
    const ends: number[] = [];
    const runCost = new Float64Array(perTry.length);
    const runEnds = new Float64Array(perTry.length);
    let sum = head;
    perTry.forEach((list, r) => {
      list.forEach((c, i) => {
        sum += c;
        runOf.push(r);
        tryOf.push(i);
        cost.push(c);
        ends.push(sum);
        runCost[r] += c;
      });
      runEnds[r] = sum;
    });
    return {
      variant,
      who,
      model,
      names: namesOf(part, variant),
      code: CODE[`${part}:${variant}`]!,
      head,
      runOf: Int32Array.from(runOf),
      tryOf: Int32Array.from(tryOf),
      cost: Float64Array.from(cost),
      ends: Float64Array.from(ends),
      runCost,
      runEnds,
      total: sum,
      finish: 0,
      rank: 0,
    };
  });
  const max = Math.max(1, ...lanes.map((l) => l.total));
  for (const lane of lanes) {
    lane.finish = START + (RACE * lane.total) / max;
    lane.rank = 1 + lanes.filter((other) => other.total < lane.total).length;
  }
  const main = lanes[0]!.model.runs[0]!;
  const chartMax = Math.max(1, ...main.tries.filter((tr) => !tr.fits).map((tr) => tr.screen + tr.reads));
  const slots = Math.max(1, ...lanes.map((l) => l.model.runs[0]!.tries.length + (l.model.runs[0]!.unchecked ? 1 : 0)));
  const runMax = Math.max(1, ...lanes.map((l) => l.runCost.reduce((a, b) => Math.max(a, b), 0)));
  const end = START + RACE;
  return { part, lanes, max, end, duration: end + OUTRO, chartMax, slots, runMax };
}

/** Where a lane is at `t`: every lane spends passes at the same rate. */
interface LaneState {
  passes: number;
  done: boolean;
  /** Still reading `knownIndices`. */
  inHead: boolean;
  /** The try under way (or the last one), as an index into the lane's tries; -1 before the first. */
  entry: number;
  /** Passes into it. */
  into: number;
}

function laneAt(race: Race, lane: Lane, t: number): LaneState {
  const passes = Math.min(lane.total, clamp((t - START) / RACE, 0, 1) * race.max);
  const done = passes >= lane.total && t >= START;
  const count = lane.ends.length;
  if (passes < lane.head || count === 0) return { passes, done, inHead: passes < lane.head, entry: -1, into: 0 };
  const entry = done ? count - 1 : Math.min(count - 1, lastAtOrBefore(lane.ends, passes) + 1);
  const into = passes - (entry > 0 ? lane.ends[entry - 1]! : lane.head);
  return { passes, done, inHead: false, entry, into };
}

/** Part 1: the barcodes this lane has finished, and their answers added up. */
function laneSum(lane: Lane, state: LaneState): { runs: number; sum: number } {
  const model = lane.model;
  const runs = state.done ? model.runs.length : state.entry < 0 ? 0 : lane.runOf[state.entry]!;
  let sum = 0;
  for (let r = 0; r < runs; r++) sum += model.runs[r]!.answer;
  return { runs, sum };
}

const ordinal = (n: number) => (n === 1 ? "1st" : n === 2 ? "2nd" : n === 3 ? "3rd" : `${n}th`);

interface RaceScene {
  ctx: CanvasRenderingContext2D;
  theme: Theme;
  width: number;
  height: number;
  race: Race;
  /** The file picked in the code panel: its lane is outlined. */
  variant: string;
  status(text: string): void;
}

function drawRace(scene: RaceScene, t: number) {
  const { ctx, theme, width, height, race } = scene;
  ctx.clearRect(0, 0, width, height);
  ctx.font = `11px ${theme.font}`;
  ctx.fillStyle = theme.muted;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  const n = race.lanes[0]!.model.runs.reduce((sum, r) => sum + r.code.length, 0);
  const head = race.part === 1 ? `${fmt(race.lanes[0]!.model.runs.length)} BARCODES` : `${fmt(n)} COLOURS`;
  ctx.fillText(`${head} · ALL FOUR · THE SAME LOOP PASSES PER SECOND (TIMES: SEE THE REVIEW)`, PAD, HUD_Y);

  const gap = 10;
  const top = TOP - 8;
  const laneH = (height - PAD - top - gap * (race.lanes.length - 1)) / race.lanes.length;
  race.lanes.forEach((lane, i) => drawLane(scene, lane, t, { x: PAD, y: top + i * (laneH + gap), w: width - 2 * PAD, h: laneH }));

  const passes = Math.min(race.max, clamp((t - START) / RACE, 0, 1) * race.max);
  const last = race.lanes.reduce((a, b) => (a.total >= b.total ? a : b));
  scene.status(t >= race.end ? `Answer: ${fmt(last.model.total)} · every file agrees` : `Race · ${fmt(Math.floor(passes))} passes each`);
}

function drawLane(scene: RaceScene, lane: Lane, t: number, box: Rect) {
  const { ctx, theme, race } = scene;
  const state = laneAt(race, lane, t);
  const picked = lane.variant === scene.variant;
  const model = lane.model;

  ctx.fillStyle = theme.surface;
  ctx.globalAlpha = 0.6;
  ctx.beginPath();
  ctx.roundRect(box.x, box.y, box.w, box.h, 8);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.strokeStyle = picked ? theme.accent : theme.border;
  ctx.lineWidth = picked ? 1.5 : 1;
  ctx.stroke();

  // Header: who, what sets the file apart, and where it is.
  const hy = box.y + 14;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.font = `700 12px ${theme.font}`;
  ctx.fillStyle = theme.text;
  ctx.fillText(lane.who, box.x + 10, hy);
  const whoW = ctx.measureText(lane.who).width;

  const { names } = lane;
  let where: string;
  if (state.done) where = `✓ ${ordinal(lane.rank)} · ${names.total} = ${fmt(model.total)} · ${fmt(lane.total)} passes`;
  else if (t < START) where = "";
  else if (state.inHead) where = `reading knownIndices · ${fmt(Math.floor(state.passes))} passes`;
  else if (race.part === 1) {
    const { runs, sum } = laneSum(lane, state);
    where = `barcode ${fmt(runs + 1)} / ${fmt(model.runs.length)} · ${names.total} ${fmt(sum)} · ${fmt(Math.floor(state.passes))} passes`;
  } else {
    const tr = model.runs[0]!.tries[lane.tryOf[state.entry]!]!;
    where = `${names.k} ${fmt(tr.k)} · ${fmt(Math.floor(state.passes))} passes`;
  }
  ctx.font = `${state.done ? "700 " : ""}11px ${theme.font}`;
  ctx.fillStyle = state.done ? theme.accent : theme.text;
  ctx.textAlign = "right";
  ctx.fillText(where, box.x + box.w - 10, hy);
  const whereW = ctx.measureText(where).width;
  // What sets the file apart, while it fits beside the rest.
  ctx.font = `10px ${theme.font}`;
  const note = laneNote(race.part, lane.variant);
  if (18 + whoW + ctx.measureText(note).width + 16 + whereW <= box.w - 20) {
    ctx.fillStyle = theme.muted;
    ctx.textAlign = "left";
    ctx.fillText(note, box.x + 18 + whoW, hy);
  }

  // The track: passes spent, on one scale for every lane, with this lane's finish line.
  const tx = box.x + 10;
  const tw = box.w - 20;
  const ty = box.y + box.h - 12;
  ctx.fillStyle = theme.inkTint;
  ctx.fillRect(tx, ty, tw, 4);
  ctx.fillStyle = state.done ? theme.accent : theme.inkSoft;
  ctx.fillRect(tx, ty, (tw * state.passes) / race.max, 4);
  const fx = tx + (tw * lane.total) / race.max;
  ctx.strokeStyle = theme.text;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(fx, ty - 4);
  ctx.lineTo(fx, ty + 8);
  ctx.stroke();

  const chart = { x: box.x + 10, y: box.y + 28, w: box.w - 20, h: Math.max(10, box.h - 28 - 22) };
  if (race.part === 2) drawLaneChart(scene, lane, state, chart);
  else drawLaneRuns(scene, lane, state, chart);
}

/** Part 2: a bar per `k` tried, its passes on the race's one scale, up to where the lane is. */
function drawLaneChart(scene: RaceScene, lane: Lane, state: LaneState, chart: Rect) {
  const { ctx, theme, race } = scene;
  const run = lane.model.runs[0]!;
  const bw = chart.w / race.slots;
  const yOf = (v: number) => chart.y + chart.h - Math.min(1, v / race.chartMax) * chart.h;
  ctx.strokeStyle = theme.border;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(chart.x, chart.y + chart.h + 0.5);
  ctx.lineTo(chart.x + chart.w, chart.y + chart.h + 0.5);
  ctx.stroke();
  drawGuide(scene, chart, race.slots, race.chartMax, lane.names.k, lane.variant === "");
  if (state.inHead) {
    drawLabel(scene, `knownIndices: copying the ${fmt(lane.model.known!.length)} known colours out of ${fmt(run.code.length)}`, chart.x + 4, chart.y + chart.h / 2, "left", theme.muted);
    return;
  }
  if (state.entry < 0) return;
  // Batched: the tries done in one colour, the one that fits in the accent.
  ctx.fillStyle = theme.muted;
  ctx.globalAlpha = 0.75;
  ctx.beginPath();
  for (let e = 0; e <= state.entry; e++) {
    const v = e < state.entry || state.done ? lane.cost[e]! : state.into;
    const i = lane.tryOf[e]!;
    if (run.tries[i]!.fits) continue;
    ctx.rect(chart.x + i * bw, yOf(v), Math.max(0.6, bw - (bw > 3 ? 1 : 0)), chart.y + chart.h - yOf(v));
  }
  ctx.fill();
  ctx.globalAlpha = 1;
  const last = run.tries.at(-1);
  if (last?.fits && state.entry === lane.ends.length - 1) {
    const v = state.done ? lane.cost[state.entry]! : state.into;
    const i = lane.tryOf[state.entry]!;
    ctx.fillStyle = theme.accent;
    ctx.fillRect(chart.x + i * bw, yOf(v), Math.max(0.6, bw - (bw > 3 ? 1 : 0)), chart.y + chart.h - yOf(v));
  }
}

/** Part 1: a bar per barcode, the passes the lane spends on it, on the race's one scale. */
function drawLaneRuns(scene: RaceScene, lane: Lane, state: LaneState, chart: Rect) {
  const { ctx, theme, race } = scene;
  const runs = lane.runCost.length;
  const bw = chart.w / Math.max(1, runs);
  const yOf = (v: number) => chart.y + chart.h - Math.min(1, v / race.runMax) * chart.h;
  ctx.strokeStyle = theme.border;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(chart.x, chart.y + chart.h + 0.5);
  ctx.lineTo(chart.x + chart.w, chart.y + chart.h + 0.5);
  ctx.stroke();
  ctx.fillStyle = state.done ? theme.accent : theme.muted;
  ctx.globalAlpha = state.done ? 0.85 : 0.75;
  ctx.beginPath();
  for (let r = 0; r < runs; r++) {
    const before = r > 0 ? lane.runEnds[r - 1]! : 0;
    if (state.passes <= before && !(state.done && lane.runCost[r] === 0)) break;
    const v = Math.min(lane.runCost[r]!, state.passes - before);
    ctx.rect(chart.x + r * bw, yOf(v), Math.max(0.6, bw - (bw > 3 ? 2 : 0)), chart.y + chart.h - yOf(v));
  }
  ctx.fill();
  ctx.globalAlpha = 1;
  if (bw >= 30 && race.lanes[0] === lane) drawLabel(scene, "passes per barcode", chart.x + 4, chart.y + 6, "left", theme.muted);
}

function raceTrace(race: Race, variant: string, t: number): Trace {
  const lane = race.lanes.find((l) => l.variant === variant) ?? race.lanes[0]!;
  const { code, names, model } = lane;
  if (t < START) return { line: code.start, vars: {} };
  const state = laneAt(race, lane, t);
  if (state.done) return { line: code.end, vars: { [names.total]: model.total } };
  if (state.inHead) return { line: code.readKnown!, vars: { knownCount: lastAtOrBeforeInt(model.known!, Math.floor(state.passes) - 1) + 1 } };
  const run = model.runs[lane.runOf[state.entry]!]!;
  const tr = run.tries[lane.tryOf[state.entry]!]!;
  const vars: Record<string, string | number> = {};
  if (race.part === 1) vars[names.code] = run.code;
  vars[names.k] = tr.k;
  if (race.part === 1) vars[names.total] = laneSum(lane, state).sum;
  return { line: code.loop, vars };
}

function raceCues(race: Race): SoundCue[] {
  const cues: SoundCue[] = race.lanes.map((lane) => ({ at: lane.finish, sound: "coin" as const, gain: 0.8, pitch: scaleStep(8 - 2 * lane.rank) }));
  cues.push({ at: race.end, sound: "boom" }, { at: race.end, sound: "jackpot", gain: 0.9 });
  return cues.sort((a, b) => a.at - b.at);
}

function raceChapters(race: Race): Chapter[] {
  const out: Chapter[] = [{ label: "Race", start: 0 }];
  const byFinish = [...race.lanes].sort((a, b) => a.finish - b.finish);
  for (const lane of byFinish) {
    if (lane.finish >= race.end - 0.01) break;
    if (lane.finish - out.at(-1)!.start >= race.duration * 0.12) out.push({ label: `${lane.who} ✓`, start: lane.finish });
  }
  out.push({ label: "Answer", start: race.end });
  return out;
}

// --- entry point -----------------------------------------------------------------

/** "6 barcodes · 40 colours". */
function inputLabel(text: string, part: Part): string {
  const lines = text.split("\n");
  const colours = lines.reduce((sum, l) => sum + l.length, 0);
  return part === 1 ? `${fmt(lines.length)} barcodes · ${fmt(colours)} colours` : `${fmt(colours)} colours`;
}

export default defineVisualization({
  options: [
    {
      id: "version",
      label: "Input",
      choices: [
        { value: "small", label: { 1: `Sample · ${inputLabel(sample1, 1)}`, 2: `Sample · ${inputLabel(sample2, 2)}` } },
        { value: "full", label: (input, part) => `${input.name} · ${inputLabel(input.text, part)}`, needsInput: true },
      ],
    },
    {
      id: "view",
      label: "View",
      choices: [
        { value: "one", label: "One solution, step by step" },
        { value: "race", label: "All four, racing" },
      ],
    },
  ],

  run({ canvas, ctx, width, height, input, part, variant, options, play, status, onResize, onThemeChange }) {
    const version: Version = options.version === "full" ? "full" : "small";
    const view: View = options.view === "race" ? "race" : "one";
    const text = version === "small" ? (part === 1 ? sample1 : sample2) : input;
    const model = solve(text, part, variant ?? "");
    if (model.runs.length === 0 || model.runs.every((run) => run.code.length === 0)) {
      status("No barcode in the input");
      return;
    }

    if (view === "race") {
      const race = createRace(text, part);
      const scene: RaceScene = { ctx, theme: readTheme(canvas), width, height, race, variant: variant ?? "", status };
      onResize((size) => Object.assign(scene, size));
      onThemeChange(() => (scene.theme = readTheme(canvas)));
      play({
        duration: race.duration,
        draw: (t) => drawRace(scene, t),
        autoSpeed: () => 1,
        chapters: raceChapters(race),
        trace: (t) => raceTrace(race, variant ?? "", t),
        cues: raceCues(race),
      });
      return;
    }

    const detail = version === "small";
    const schedule = createSchedule(model, detail);
    const offsets = new Int32Array(model.runs.length);
    for (let r = 1; r < model.runs.length; r++) offsets[r] = offsets[r - 1]! + model.runs[r - 1]!.code.length + 1;
    // One scale for every file: the most passes Aleix's loop makes on a k that clashes (the k that fits overflows).
    const main = variant ? solve(text, part, "") : model;
    const chartMax = part === 2 ? Math.max(1, ...main.runs[0]!.tries.filter((tr) => !tr.fits).map((tr) => tr.screen + tr.reads)) : 1;
    const knownTape = model.known !== undefined;

    const scene: Scene = {
      ctx,
      theme: readTheme(canvas),
      model,
      schedule,
      detail,
      names: namesOf(part, variant ?? ""),
      code: CODE[`${part}:${variant ?? ""}`]!,
      offsets,
      chartMax,
      cost: costs(model).perTry[0] ?? [],
      status,
      ...layout(part, width, height, knownTape),
    };
    onResize((size) => Object.assign(scene, layout(part, size.width, size.height, knownTape)));
    onThemeChange(() => (scene.theme = readTheme(canvas)));

    const timeline: Timeline = {
      duration: schedule.duration,
      draw: (t) => draw(scene, t),
      autoSpeed: autoSpeedOf(schedule, detail),
      chapters: chapters(model, schedule, detail),
      trace: (t) => trace(scene, t),
      cues: soundCues(model, schedule, detail),
    };
    play(timeline);
  },
});
