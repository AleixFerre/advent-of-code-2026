/**
 * Day 5, replayed as each file runs it.
 *
 * On the left, the microwave: the display shows the value being pressed (a
 * "visit"), and the keypad lists the buttons in input order. Each button
 * lights up as the code presses it, and its row shows what the screen would
 * read next and what the code did with that number, in the file's own terms
 * (added, already in the Set, past the limit, already explored…).
 *
 * On the right, every value the screen can show as one cell: 0–999 in part 1
 * (three presses never get past it with one-digit buttons), 40 to a row, and
 * 0–9,999 in part 2, a hundred to a row, so there a cell's row is the
 * value's hundreds and its column the last two digits. A cell fills as the
 * file stores the number:
 * - Aleix's part 1 rebuilds `values` every press, so the level being built
 *   is solid, the level being pressed is pale, and older values it dropped
 *   are only ghosts: the sum is the last level alone.
 * - Arnau's part 1 keeps every number in `solutions` with a flag: explored
 *   (`true`) solid, still to press (`false`) pale.
 * - Joel's part 1 fills `allReachedNumbers` and marks with a dot what is in
 *   `nextLevel`, including numbers reached before, which it presses again.
 * - The reference fills `seen` and dots `next`.
 * - Part 2 (all four are the same breadth-first search): solid once
 *   visited, pale while waiting in the queue (Arnau's `solutions`).
 *
 * Under the grid, the list the loop walks (each level in part 1, the queue in
 * part 2), and at the bottom left the sum: Aleix's, Arnau's and Joel's add up
 * at the very end; the reference keeps a running `sum`.
 *
 * On the sample, part 1 shows every press as a step of its own, and part 2
 * its first visits; after that each visit is swept in one go and the auto
 * speed takes over. Everything is drawn from the timeline position alone, so
 * it can be scrubbed. Blueprint style, as the other days.
 *
 * Sounds: a tick per press, a coin when a press finds a new number (higher
 * for longer numbers), a pop per visit while sweeping, and a bass drop and a
 * jackpot on the answer.
 */
import type { Part } from "../../domain/day";
import { scaleStep, type SoundCue } from "../../domain/sound";
import { defineVisualization, type Chapter, type Trace } from "../../domain/visualization";
import { LIMIT, outcomeOf, solve, type Button, type Day5Model, type Kind, type Outcome } from "./model";
import sample from "./sample.txt?raw";

const PAD = 16;
const HUD_Y = 22;
const TOP = 44;
const ROW_H = 22;
const DISPLAY_H = 58;
const BOX_H = 48;
const STRIP_H = 52;

// Timing, in timeline seconds at 1×.
const START = 0.6;
const DETAIL = { head: 0.35, step: 0.34, tail: 0.3, level: 1.1 };
const SWEEP = { visit: 0.3, tailShare: 0.2 };
/** Part 2: visits shown press by press before the sweep. */
const DETAIL_VISITS = 3;
const REVEAL = 0.6;
const OUTRO = 2.5;
/** Real seconds the scan takes to slow down by a factor of e before the answer (256× to 1× in 1 s). */
const BRAKE = 1 / Math.log(256);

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
  /** The value being pressed. */
  value: string;
  /** What a press returns, if the code names it. */
  result?: string;
  /** Part 1: the level counter and how it counts (`press 0`, `depth 1`). */
  level: string;
  levelBase: 0 | 1;
  /** The list the loop walks. */
  walk: string;
  /** What is summed at the end, and what a solid / pale / dotted cell is. */
  summed: string;
  solid: string;
  pale?: string;
  ghost?: string;
  dot?: string;
  /** Parameter name inside the button closures. */
  param: string;
  /** Operand names in the closures, by kind. */
  operands: Partial<Record<Kind, [string] | [string, string]>>;
  /** What each outcome is called on the keypad. */
  tags: Partial<Record<Outcome, string>>;
  /** The answer, as the code holds it. */
  total: string;
}

function namesOf(part: Part, variant: string): Names {
  if (variant === "arnau") {
    const common = { param: "x", operands: { append: ["n"], multiply: ["n"], divide: ["n"], replace: ["n", "m"] } as Names["operands"], level: "i", levelBase: 0 as const };
    return part === 1
      ? { ...common, value: "solution[0]", result: "result", walk: "[...solutions].filter(a=>!a[1])", summed: "solutions", solid: "solutions: true", pale: "solutions: false", tags: { new: "set(result,false)", seen: "has(result)" }, total: "sum of keys" }
      : { ...common, value: "solution", result: "result", walk: "solutions", summed: "exploredSolutions", solid: "exploredSolutions", pale: "solutions", tags: { new: "add", explored: "explored", over: "≥ maxNumber", waiting: "already in solutions" }, total: "sum" };
  }
  if (variant === "joel") {
    const common = { param: "current", operands: { append: ["appendVal"], multiply: ["factor"], divide: ["divisor"], replace: ["target", "replacement"] } as Names["operands"], level: "depth", levelBase: 1 as const };
    return part === 1
      ? { ...common, value: "currentVal", result: "result", walk: "currentLevel", summed: "allReachedNumbers", solid: "allReachedNumbers", dot: "nextLevel", tags: { new: "new to both", again: "nextLevel only", dup: "in nextLevel" }, total: "totalSum" }
      : { ...common, value: "current", result: "nextVal", walk: "queue", summed: "visited", solid: "visited, polled", pale: "visited, in queue", tags: { new: "add", seen: "visited", over: "> MAX_DISPLAY_VALUE" }, total: "totalSum" };
  }
  if (variant === "reference") {
    const common = { param: "value", operands: { append: ["tail"], multiply: ["factor"], divide: ["divisor"], replace: ["a", "b"] } as Names["operands"], level: "press", levelBase: 0 as const };
    return part === 1
      ? { ...common, value: "value", result: "result", walk: "frontier", summed: "seen", solid: "seen", dot: "next", tags: { new: "sum += result", seen: "seen" }, total: "sum" }
      : { ...common, value: "value", result: "next", walk: "queue[head..tail)", summed: "seen", solid: "seen, passed", pale: "seen, in queue", tags: { new: "sum += next", seen: "seen", over: "≥ LIMIT" }, total: "sum" };
  }
  const common = { param: "value", operands: { append: ["digit"], multiply: ["factor"], divide: ["divisor"], replace: ["from", "to"] } as Names["operands"], level: "press", levelBase: 0 as const };
  return part === 1
    ? { ...common, value: "value", walk: "values", summed: "values", solid: "new Set (this press)", pale: "values", ghost: "dropped", tags: { new: "into the Set", dup: "already in it" }, total: "sum" }
    : { ...common, value: "value", result: "next", walk: "queue", summed: "reachable", solid: "reachable, passed", pale: "reachable, in queue", tags: { new: "add", seen: "reachable.has", over: "≥ LIMIT" }, total: "sum" };
}

/** The lines of a file the trace points at, each found exactly once in it. */
export interface Code {
  start: string;
  /** Part 1: the level loop, and what ends a level. */
  level?: string;
  levelEnd?: string;
  /** The start of a visit. */
  visit: string;
  /** The press of one button. */
  press: string;
  /** The check of a result (by outcome), and storing a new one. */
  check: Partial<Record<Outcome, string>>;
  store: string;
  /** Joel's part 1: the second Set a result goes into. */
  store2?: string;
  /** After the presses of a visit (Arnau marking the value explored). */
  visitEnd?: string;
  /** Each button's closure, by kind. */
  kinds: Record<Kind, string>;
  end: string;
}

/** By `part:variant` ("" is Aleix's). */
export const CODE: Record<string, Code> = {
  // `day5-1-aleix.ts`.
  "1:": {
    start: "let values = new Set([0]);",
    level: "for (let press = 0; press < PRESSES; press++) {",
    levelEnd: "    values = new Set(",
    visit: "[...values].flatMap(value => buttons.map(button => button(value)))",
    press: "[...values].flatMap(value => buttons.map(button => button(value)))",
    check: { new: "    values = new Set(", dup: "    values = new Set(" },
    store: "    values = new Set(",
    kinds: {
      append: "return value => value * 10 + digit;",
      multiply: "return value => value * factor;",
      divide: "return value => Math.floor(value / divisor);",
      replace: "return value => Number(String(value).replaceAll(from, to));",
      oct: "return value => Number(value.toString(8));",
      bksp: "return value => Math.floor(value / 10);",
    },
    end: "console.log(values.values().reduce((acc, curr) => acc + curr, 0));",
  },
  // `day5-2-aleix.ts`.
  "2:": {
    start: "const reachable = new Set([0]);",
    visit: "for (const value of queue) {",
    press: "const next = button(value);",
    check: { new: "if (next < LIMIT && !reachable.has(next)) {", seen: "if (next < LIMIT && !reachable.has(next)) {", over: "if (next < LIMIT && !reachable.has(next)) {" },
    store: "reachable.add(next);",
    kinds: {
      append: "return value => value * 10 + digit;",
      multiply: "return value => value * factor;",
      divide: "return value => Math.floor(value / divisor);",
      replace: "return value => Number(String(value).replaceAll(from, to));",
      oct: "return value => Number(value.toString(8));",
      bksp: "return value => Math.floor(value / 10);",
    },
    end: "console.log(reachable.values().reduce((acc, curr) => acc + curr, 0));",
  },
  // `day5-1-arnau.ts`.
  "1:arnau": {
    start: "solutions.set(0,false);",
    level: "for ( let i = 0; i < iterations; i++){ // Do X iterations",
    visit: "[...solutions].filter(a=>!a[1]).forEach(solution => { // iterate each unexplored number",
    press: "let result = buttonFunction(solution[0]); // execute button",
    check: { new: "if (!solutions.has(result)){ // test if it has been seen", seen: "if (!solutions.has(result)){ // test if it has been seen" },
    store: "solutions.set(result,false) // add number to set",
    visitEnd: "solutions.set(solution[0],true);",
    kinds: {
      append: "const makeAppend = (n: number): Fn => (x) => x * 10 + n;",
      multiply: "const makeMult = (n: number): Fn => (x) => x * n;",
      divide: "const makeDiv = (n: number): Fn => (x) => Math.trunc(x / n);",
      replace: "const replace = (n: number,m:number): Fn => (x) => Number(x.toString().replaceAll(n.toString(),m.toString()));",
      oct: "const octal =  (x:number) => Number(x.toString(8));",
      bksp: "const bksp = (x:number) => Math.trunc(x / 10);",
    },
    end: "console.log([...solutions].reduce((val,solution)=>solution[0]+val,0));",
  },
  // `day5-2-arnau.ts`.
  "2:arnau": {
    start: "solutions.add(0);",
    visit: "solutions.forEach(solution => { // iterate each unexplored number",
    press: "let result = buttonFunction(solution); // execute button",
    check: {
      new: "if (!exploredSolutions.has(result) && result < maxNumber){",
      waiting: "if (!exploredSolutions.has(result) && result < maxNumber){",
      explored: "if (!exploredSolutions.has(result) && result < maxNumber){",
      over: "if (!exploredSolutions.has(result) && result < maxNumber){",
    },
    store: "solutions.add(result) // add number to set",
    visitEnd: "exploredSolutions.add(solution); // check number as explored",
    kinds: {
      append: "const makeAppend = (n: number): Fn => (x) => x * 10 + n;",
      multiply: "const makeMult = (n: number): Fn => (x) => x * n;",
      divide: "const makeDiv = (n: number): Fn => (x) => Math.trunc(x / n);",
      replace: "const replace = (n: number,m:number): Fn => (x) => Number(x.toString().replaceAll(n.toString(),m.toString()));",
      oct: "const octal =  (x:number) => Number(x.toString(8));",
      bksp: "const bksp = (x:number) => Math.trunc(x / 10);",
    },
    end: "console.log([...exploredSolutions].reduce((val,solution)=>solution+val,0));",
  },
  // `day5-1-joel.java`.
  "1:joel": {
    start: "currentLevel.add(0L);",
    level: "for (int depth = 1; depth <= 3; depth++) {",
    levelEnd: "currentLevel = nextLevel;",
    visit: "for (Long currentVal : currentLevel) {",
    press: "long result = button.apply(currentVal);",
    check: { new: "nextLevel.add(result);", again: "nextLevel.add(result);", dup: "nextLevel.add(result);" },
    store: "nextLevel.add(result);",
    store2: "allReachedNumbers.add(result);",
    kinds: {
      append: "return Long.parseLong(String.valueOf(current) + appendVal);",
      multiply: "buttons.add(current -> current * factor);",
      divide: "buttons.add(current -> current / divisor);",
      replace: "String result = s.replace(target, replacement);",
      oct: "buttons.add(current -> Long.parseLong(Long.toString(current, 8)));",
      bksp: "buttons.add(current -> (current < 10) ? 0L : current / 10);",
    },
    end: "return allReachedNumbers.stream().mapToLong(Long::longValue).sum();",
  },
  // `day5-2-joel.java`.
  "2:joel": {
    start: "queue.add(0L);",
    visit: "long current = queue.poll();",
    press: "long nextVal = button.apply(current);",
    check: { over: "if (nextVal <= MAX_DISPLAY_VALUE) {", seen: "if (!visited.contains(nextVal)) {", new: "if (!visited.contains(nextVal)) {" },
    store: "visited.add(nextVal);",
    kinds: {
      append: "return Long.parseLong(String.valueOf(current) + appendVal);",
      multiply: "buttons.add(current -> current * factor);",
      divide: "buttons.add(current -> current / divisor);",
      replace: "String result = s.replace(target, replacement);",
      oct: "buttons.add(current -> Long.parseLong(Long.toString(current, 8)));",
      bksp: "buttons.add(current -> (current < 10) ? 0L : current / 10);",
    },
    end: "return visited.stream().mapToLong(Long::longValue).sum();",
  },
  // `day5-1-reference.ts`.
  "1:reference": {
    start: "const seen = new Set([0]);",
    level: "for (let press = 0; press < presses && frontier.length > 0; press++) {",
    levelEnd: "frontier = next;",
    visit: "for (const value of frontier) {",
    press: "const result = button(value);",
    check: { seen: "if (seen.has(result)) continue;", new: "if (seen.has(result)) continue;" },
    store: "sum += result;",
    kinds: {
      append: "return (value) => (value === 0 ? tail : value * shift + tail);",
      multiply: "return (value) => value * factor;",
      divide: "return (value) => Math.floor(value / divisor);",
      replace: "result += (digit === a ? b : digit) * place;",
      oct: "for (let place = 1; value > 0; place *= 10, value = Math.floor(value / 8))",
      bksp: "return (value) => Math.floor(value / 10);",
    },
    end: "console.log(sumReachable(buttons, PRESSES));",
  },
  // `day5-2-reference.ts`.
  "2:reference": {
    start: "queue[tail++] = 0;",
    visit: "const value = queue[head];",
    press: "const next = button(value);",
    check: { over: "if (next >= LIMIT || seen[next]) continue;", seen: "if (next >= LIMIT || seen[next]) continue;", new: "if (next >= LIMIT || seen[next]) continue;" },
    store: "sum += next;",
    kinds: {
      append: "return (value) => (value === 0 ? tail : value * shift + tail);",
      multiply: "return (value) => value * factor;",
      divide: "return (value) => (value / divisor) | 0;",
      replace: "result += (digit === a ? b : digit) * place;",
      oct: "for (let place = 1; value > 0; place *= 10, value >>= 3) result += (value & 7) * place;",
      bksp: "if (label === 'bksp') return (value) => (value / 10) | 0;",
    },
    end: "console.log(sumReachable(buttons));",
  },
};

// --- schedule ------------------------------------------------------------------

/** A stretch of the timeline: a level starting (part 1), or one visit. */
interface Beat {
  kind: "level" | "visit";
  /** The visit, or (a level) the first visit of the level. */
  visit: number;
  level: number;
  start: number;
  head: number;
  stepDur: number;
  steps: number;
  tail: number;
  detail: boolean;
  /** Steps (detail) or sweep beats before this one, for the auto speed. */
  before: number;
}

const beatEnd = (b: Beat) => b.start + b.head + b.steps * b.stepDur + b.tail;

interface Schedule {
  beats: Beat[];
  starts: Float64Array;
  /** The visit beats, by visit. */
  visitBeat: Int32Array;
  scanEnd: number;
  answerAt: number;
  duration: number;
  /** When the sweep starts (part 2), or the scan's end. */
  sweepStart: number;
}

function createSchedule(model: Day5Model): Schedule {
  const beats: Beat[] = [];
  const visitBeat = new Int32Array(model.visits.length);
  const n = model.buttons.length;
  let t = START;
  let steps = 0;
  let sweeps = 0;
  let sweepStart = Infinity;
  const push = (beat: Omit<Beat, "start" | "before">) => {
    beats.push({ ...beat, start: t, before: beat.detail ? steps : sweeps });
    t = beatEnd(beats.at(-1)!);
    if (beat.detail) steps += beat.steps;
    else sweeps++;
  };
  model.visits.forEach((visit, v) => {
    if (model.part === 1 && model.levelStarts.includes(v)) {
      push({ kind: "level", visit: v, level: visit.level, head: 0, stepDur: 0, steps: 0, tail: DETAIL.level, detail: true });
    }
    visitBeat[v] = beats.length;
    if (model.part === 1 || v < DETAIL_VISITS) {
      push({ kind: "visit", visit: v, level: visit.level, head: DETAIL.head, stepDur: DETAIL.step, steps: n, tail: DETAIL.tail, detail: true });
    } else {
      if (sweepStart === Infinity) sweepStart = t;
      const tail = SWEEP.visit * SWEEP.tailShare;
      push({ kind: "visit", visit: v, level: 0, head: 0, stepDur: (SWEEP.visit - tail) / n, steps: n, tail, detail: false });
    }
  });
  const scanEnd = t;
  const answerAt = scanEnd + REVEAL;
  return {
    beats,
    starts: Float64Array.from(beats.map((b) => b.start)),
    visitBeat,
    scanEnd,
    answerAt,
    duration: answerAt + OUTRO,
    sweepStart: Math.min(sweepStart, scanEnd),
  };
}

/** Where the replay is at `t`. */
interface ScanState {
  beat?: Beat;
  /** Presses done in the beat, fractional (0 during the head). */
  stepsDone: number;
  inTail: boolean;
  /** Presses done in the whole run. */
  presses: number;
  /** The visit under way (or the last one), -1 before the first. */
  visit: number;
  done: boolean;
}

function scanAt(model: Day5Model, schedule: Schedule, t: number): ScanState {
  const n = model.buttons.length;
  const total = model.visits.length * n;
  if (t >= schedule.scanEnd) return { stepsDone: 0, inTail: false, presses: total, visit: model.visits.length - 1, done: true };
  const k = lastAtOrBefore(schedule.starts, t);
  if (k < 0) return { stepsDone: 0, inTail: false, presses: 0, visit: -1, done: false };
  const beat = schedule.beats[k]!;
  const u = t - beat.start;
  const stepsDone = beat.steps > 0 ? clamp((u - beat.head) / beat.stepDur, 0, beat.steps) : 0;
  const inTail = u >= beat.head + beat.steps * beat.stepDur;
  if (beat.kind === "level") return { beat, stepsDone: 0, inTail, presses: beat.visit * n, visit: beat.visit - 1, done: false };
  return { beat, stepsDone, inTail, presses: beat.visit * n + Math.floor(stepsDone), visit: beat.visit, done: false };
}

function autoSpeedOf(schedule: Schedule): (t: number) => number {
  return (t) => {
    if (t < START || t > schedule.scanEnd) return 1;
    const k = Math.max(0, lastAtOrBefore(schedule.starts, t));
    const beat = schedule.beats[k]!;
    const into = clamp((t - beat.start) / Math.max(1e-9, beatEnd(beat) - beat.start), 0, 1);
    const speed = beat.detail ? 1 + (beat.before + into * beat.steps) / 40 : 1 + ((beat.before + into) / 12) ** 2;
    return Math.min(speed, 1 + Math.max(0, schedule.scanEnd - t) / BRAKE);
  };
}

// --- what the code holds at a moment ------------------------------------------------

const SOLID = 1;
const PALE = 2;
const GHOST = 4;
const DOT = 8;

/** Part 2: when each value is found (press index; -1 for 0, found before the first press) and visited. */
interface Search {
  foundAt: Int32Array;
  visitOf: Int32Array;
  /** Running sum after each press (the reference's `sum`). */
  sumAfter: Float64Array;
}

function createSearch(model: Day5Model): Search {
  const foundAt = new Int32Array(LIMIT).fill(0x7fffffff);
  const visitOf = new Int32Array(LIMIT).fill(0x7fffffff);
  foundAt[0] = -1;
  model.visits.forEach((v, i) => (visitOf[v.value] = i));
  const sumAfter = new Float64Array(model.results.length + 1);
  for (let p = 0; p < model.results.length; p++) {
    const isNew = outcomeOf(model, p) === "new";
    if (isNew) foundAt[model.results[p]!] = p;
    sumAfter[p + 1] = sumAfter[p]! + (isNew ? model.results[p]! : 0);
  }
  return { foundAt, visitOf, sumAfter };
}

/** Part 1: every value's cell state after `presses` presses, and what the walk and the dots hold. */
function cellsPart1(model: Day5Model, presses: number, size: number): { cells: Uint8Array; overflow: number } {
  const cells = new Uint8Array(size);
  let overflow = 0;
  const set = (v: number, flag: number) => {
    if (v < size) cells[v] = cells[v]! | flag;
    else overflow++;
  };
  const n = model.buttons.length;
  const visit = Math.min(model.visits.length - 1, Math.floor(presses / n));
  const done = presses >= model.visits.length * n;
  const level = model.visits[Math.max(0, visit)]?.level ?? 0;
  const levelStart = model.levelStarts[level] ?? 0;
  const variant = model.variant;

  if (variant === "") {
    // `values` is replaced every press: what is pressed now (pale), the Set being built (solid), the rest dropped.
    const ever = new Set<number>([0]);
    for (let p = 0; p < presses; p++) ever.add(model.results[p]!);
    const building = new Set<number>();
    for (let p = levelStart * n; p < presses; p++) building.add(model.results[p]!);
    const pressing = new Set<number>(done ? [] : model.visits.slice(levelStart, model.levelStarts[level + 1]).map((v) => v.value));
    if (presses === 0) pressing.add(0);
    for (const v of ever) set(v, building.has(v) ? SOLID : pressing.has(v) ? PALE : GHOST);
    return { cells, overflow };
  }
  if (variant === "arnau") {
    // `solutions`: explored (true) once a visit's presses are done.
    const explored = new Set<number>();
    for (let v = 0; v < Math.floor(presses / n); v++) explored.add(model.visits[v]!.value);
    set(0, explored.has(0) ? SOLID : PALE);
    for (let p = 0; p < presses; p++) {
      if (outcomeOf(model, p) === "new") set(model.results[p]!, explored.has(model.results[p]!) ? SOLID : PALE);
    }
    return { cells, overflow };
  }
  // Joel and the reference: the summed Set solid, the next level dotted.
  set(0, SOLID);
  for (let p = 0; p < presses; p++) {
    const o = outcomeOf(model, p);
    const r = model.results[p]!;
    if (o === "new") set(r, SOLID);
    const inLevel = p >= levelStart * n;
    if (!done && inLevel && (o === "new" || o === "again")) set(r, DOT);
  }
  return { cells, overflow };
}

/** The list the loop walks now: its values in order, and where the loop is in it. */
function walkAt(scene: Scene, scan: ScanState): { values: number[]; at: number; label: string } {
  const { model, names } = scene;
  if (model.part === 1) {
    const level = scan.beat?.level ?? (scan.done ? model.levelStarts.length - 2 : 0);
    const from = model.levelStarts[level] ?? 0;
    const to = model.levelStarts[level + 1] ?? model.visits.length;
    const values = model.visits.slice(from, to).map((v) => v.value);
    const at = scan.beat?.kind === "visit" ? scan.visit - from : scan.done ? values.length : -1;
    return { values, at, label: `${names.walk} (${names.level} ${level + names.levelBase})` };
  }
  // Part 2: the queue from the visit under way on. Joel's poll has taken it out, and
  // Arnau deletes it from `solutions` once explored; Aleix's array keeps every value passed.
  const search = scene.search!;
  const visit = Math.max(0, scan.visit);
  const found = scan.done ? model.visits.length : countFound(search, model, scan.presses);
  const gone = scan.done || model.variant === "joel" || (model.variant === "arnau" && scan.inTail);
  const from = gone ? visit + 1 : visit;
  const values: number[] = [];
  for (let v = from; v < Math.min(found, from + 60); v++) values.push(model.visits[v]!.value);
  const label = model.variant === "" ? `${names.walk} (${fmt(visit)} passed by for…of)` : model.variant === "joel" ? `${names.walk} (after poll)` : names.walk;
  return { values, at: gone ? -1 : 0, label };
}

/** How many values are found after `presses` presses (0 included). */
function countFound(search: Search, model: Day5Model, presses: number): number {
  let count = 1;
  // Found values are the visits, in order: binary search the last visit found by then.
  let lo = 1;
  let hi = model.visits.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (search.foundAt[model.visits[mid]!.value]! < presses) lo = mid + 1;
    else hi = mid;
  }
  count = lo;
  return count;
}

// --- layout & theme ---------------------------------------------------------------

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface Layout {
  width: number;
  height: number;
  display: Rect;
  keypad: Rect;
  box: Rect;
  grid: Rect;
  strip: Rect;
}

function layout(width: number, height: number, buttons: number): Layout {
  const leftW = clamp(width * 0.32, 210, 300);
  const display = { x: PAD, y: TOP, w: leftW, h: DISPLAY_H };
  const keypad = { x: PAD, y: display.y + display.h + 14, w: leftW, h: buttons * ROW_H };
  const box = { x: PAD, y: height - PAD - BOX_H, w: leftW, h: BOX_H };
  const gx = PAD + leftW + 28;
  const strip = { x: gx, y: height - PAD - STRIP_H, w: width - PAD - gx, h: STRIP_H };
  const grid = { x: gx + 24, y: TOP + 6, w: width - PAD - gx - 24, h: strip.y - 30 - TOP - 6 };
  return { width, height, display, keypad, box, grid, strip };
}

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

interface Scene extends Layout {
  ctx: CanvasRenderingContext2D;
  theme: Theme;
  model: Day5Model;
  schedule: Schedule;
  names: Names;
  code: Code;
  /** Part 2's precomputed search, part 1's grid size. */
  search?: Search;
  size: number;
  cols: number;
  status(text: string): void;
}

// --- drawing -------------------------------------------------------------------

function drawLabel(scene: Scene, text: string, x: number, y: number, align: "left" | "right" | "center", color: string, size = 10) {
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

const buttonText = (b: Button) => `[${b.label}]`;

/** The press under way: its index in the run and its button, if a visit is pressing one. */
function currentPress(scene: Scene, scan: ScanState): { index: number; button: number; frac: number } | undefined {
  const beat = scan.beat;
  if (!beat || beat.kind !== "visit" || scan.inTail) return undefined;
  if (beat.head > 0 && scan.stepsDone <= 0) return undefined;
  const button = Math.min(scene.model.buttons.length - 1, Math.floor(scan.stepsDone));
  return { index: beat.visit * scene.model.buttons.length + button, button, frac: scan.stepsDone - Math.floor(scan.stepsDone) };
}

function drawDisplay(scene: Scene, scan: ScanState) {
  const { ctx, theme, display, model, names } = scene;
  ctx.fillStyle = theme.inkTint;
  ctx.strokeStyle = theme.border;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(display.x, display.y, display.w, display.h, 8);
  ctx.fill();
  ctx.stroke();
  const visit = scan.visit >= 0 ? model.visits[scan.visit] : undefined;
  const value = scan.done ? undefined : (visit?.value ?? 0);
  ctx.font = `10px ${theme.font}`;
  ctx.fillStyle = theme.muted;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText(scan.done ? "done" : names.value, display.x + 10, display.y + 8);
  if (model.part === 2) {
    ctx.textAlign = "right";
    ctx.fillText("4 digits max", display.x + display.w - 10, display.y + 8);
  }
  ctx.font = `700 26px ${theme.font}`;
  ctx.fillStyle = theme.accent;
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  ctx.fillText(value === undefined ? "—" : String(value), display.x + display.w - 12, display.y + display.h / 2 + 8);
}

function drawKeypad(scene: Scene, scan: ScanState) {
  const { ctx, theme, keypad, model, names } = scene;
  const n = model.buttons.length;
  const visit = scan.visit;
  const pressing = currentPress(scene, scan);
  const pressedUpTo = !scan.beat || scan.beat.kind !== "visit" ? (scan.done ? n : 0) : scan.inTail ? n : Math.floor(scan.stepsDone) + ((pressing?.frac ?? 0) > 0.45 ? 1 : 0);
  const chipW = 64;
  model.buttons.forEach((button, b) => {
    const y = keypad.y + b * ROW_H;
    const active = pressing?.button === b;
    ctx.beginPath();
    ctx.roundRect(keypad.x, y + 2, chipW, ROW_H - 4, 5);
    ctx.fillStyle = active ? theme.accent : theme.surface;
    ctx.fill();
    ctx.strokeStyle = active ? theme.accent : theme.border;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.font = `11px ${theme.font}`;
    ctx.fillStyle = active ? theme.surface : theme.text;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(buttonText(button), keypad.x + chipW / 2, y + ROW_H / 2 + 0.5);
    if (visit < 0 || b >= pressedUpTo) return;
    const index = visit * n + b;
    const result = model.results[index]!;
    const outcome = outcomeOf(model, index);
    const isNew = outcome === "new";
    ctx.textAlign = "left";
    ctx.font = `${isNew ? "700 " : ""}11px ${theme.font}`;
    ctx.fillStyle = isNew ? theme.accent : theme.text;
    ctx.fillText(`→ ${result}`, keypad.x + chipW + 8, y + ROW_H / 2 + 0.5);
    const rw = ctx.measureText(`→ ${result}`).width;
    ctx.font = `10px ${theme.font}`;
    ctx.fillStyle = isNew ? theme.accent : theme.muted;
    const tag = names.tags[outcome] ?? outcome;
    if (keypad.x + chipW + 16 + rw + ctx.measureText(tag).width < keypad.x + keypad.w + 44) ctx.fillText(tag, keypad.x + chipW + 16 + rw, y + ROW_H / 2 + 0.5);
  });
}

/** Where cell `v` sits in the grid. */
function cellGeometry(scene: Scene) {
  const { grid, size, cols } = scene;
  const rows = Math.ceil(size / cols);
  const cell = Math.max(1, Math.min(grid.w / cols, grid.h / rows));
  const x0 = grid.x + (grid.w - cols * cell) / 2;
  return { cell, rows, x0, y0: grid.y, at: (v: number) => [x0 + (v % cols) * cell, grid.y + Math.floor(v / cols) * cell] as const };
}

function drawGrid(scene: Scene, scan: ScanState) {
  const { ctx, theme, model, size, cols, names } = scene;
  const g = cellGeometry(scene);
  const gap = g.cell >= 6 ? 1 : 0;

  // Frame and the row labels (the hundreds or thousands).
  ctx.strokeStyle = theme.border;
  ctx.lineWidth = 1;
  ctx.strokeRect(g.x0 - 0.5, g.y0 - 0.5, cols * g.cell + 1, g.rows * g.cell + 1);
  ctx.font = `9px ${theme.font}`;
  ctx.fillStyle = theme.muted;
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  // Every 200 in part 1 (5 rows of 40), every 1,000 in part 2 (10 rows of 100).
  const every = model.part === 1 ? 5 : 10;
  for (let r = 0; r < g.rows; r += every) ctx.fillText(fmt(r * cols), g.x0 - 4, g.y0 + (r + 0.5) * g.cell);

  let cells: Uint8Array;
  let overflow = 0;
  if (model.part === 1) ({ cells, overflow } = cellsPart1(model, scan.presses, size));
  else cells = cellsPart2(scene, scan);

  const paths: Record<number, Path2D> = { [SOLID]: new Path2D(), [PALE]: new Path2D(), [GHOST]: new Path2D() };
  const dots = new Path2D();
  for (let v = 0; v < size; v++) {
    const c = cells[v]!;
    if (!c) continue;
    const [x, y] = g.at(v);
    const kind = c & SOLID ? SOLID : c & PALE ? PALE : c & GHOST ? GHOST : 0;
    if (kind) paths[kind]!.rect(x + gap / 2, y + gap / 2, Math.max(0.5, g.cell - gap), Math.max(0.5, g.cell - gap));
    if (c & DOT) {
      const r = Math.max(1, g.cell * 0.18);
      dots.moveTo(x + g.cell / 2 + r, y + g.cell / 2);
      dots.arc(x + g.cell / 2, y + g.cell / 2, r, 0, Math.PI * 2);
    }
  }
  ctx.fillStyle = theme.inkSoft;
  ctx.fill(paths[PALE]!);
  ctx.globalAlpha = 0.85;
  ctx.fillStyle = theme.accent;
  ctx.fill(paths[SOLID]!);
  ctx.globalAlpha = 1;
  ctx.strokeStyle = theme.muted;
  ctx.setLineDash([2, 2]);
  ctx.lineWidth = 1;
  ctx.stroke(paths[GHOST]!);
  ctx.setLineDash([]);
  ctx.fillStyle = theme.text;
  ctx.fill(dots);

  // Numbers in big cells.
  if (g.cell >= 18) {
    ctx.font = `${Math.round(g.cell * 0.36)}px ${theme.font}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (let v = 0; v < size; v++) {
      if (!cells[v]) continue;
      const [x, y] = g.at(v);
      ctx.fillStyle = cells[v]! & SOLID ? theme.surface : theme.text;
      ctx.fillText(String(v), x + g.cell / 2, y + g.cell / 2 + 1);
    }
  }

  // The value pressed, and the result of the press under way.
  const ring = (v: number, color: string, width: number) => {
    if (v >= size || v < 0) return;
    const [x, y] = g.at(v);
    const pad = Math.min(3, g.cell * 0.3);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.strokeRect(x - pad, y - pad, g.cell + 2 * pad, g.cell + 2 * pad);
  };
  if (!scan.done && scan.visit >= 0) ring(model.visits[scan.visit]!.value, theme.text, 2);
  const pressing = currentPress(scene, scan);
  if (pressing && scan.beat?.detail && pressing.frac > 0.3) {
    const result = model.results[pressing.index]!;
    const [x, y] = result < size ? g.at(result) : [g.x0 + cols * g.cell, g.y0 + g.rows * g.cell];
    ring(result, theme.accent, 2);
    const tag = names.tags[outcomeOf(model, pressing.index)] ?? "";
    const text = result < size ? `${result} · ${tag}` : `${fmt(result)} · off the screen: ${tag}`;
    drawLabel(scene, text, x + g.cell / 2, y - 10, "center", theme.accent);
  }

  // Legend.
  const legend = [`■ ${names.solid}`, names.pale ? `▪ ${names.pale}` : "", names.ghost ? `⬚ ${names.ghost}` : "", names.dot ? `• ${names.dot}` : ""].filter(Boolean).join("   ");
  drawLabel(scene, legend, g.x0, g.y0 + g.rows * g.cell + 12, "left", theme.muted);
  if (overflow > 0) drawLabel(scene, `+${overflow} past ${fmt(size - 1)}`, g.x0 + cols * g.cell, g.y0 + g.rows * g.cell + 12, "right", theme.muted);
}

function cellsPart2(scene: Scene, scan: ScanState): Uint8Array {
  const { model } = scene;
  const search = scene.search!;
  const cells = new Uint8Array(LIMIT);
  const presses = scan.presses;
  const visit = Math.max(0, scan.visit);
  const found = scan.done ? model.visits.length : countFound(search, model, presses);
  // Arnau's value under way stays in `solutions` until its presses end; the others' is passed already.
  const passed = scan.done ? found : model.variant === "arnau" && !scan.inTail ? visit : visit + 1;
  for (let i = 0; i < found; i++) cells[model.visits[i]!.value] = i < passed ? SOLID : PALE;
  return cells;
}

/** The list the loop walks, as chips under the grid. */
function drawStrip(scene: Scene, scan: ScanState) {
  const { ctx, theme, strip, model } = scene;
  const { values, at, label } = walkAt(scene, scan);
  drawLabel(scene, label, strip.x, strip.y + 6, "left", theme.muted);
  const chipH = 20;
  const y = strip.y + 18;
  ctx.font = `10px ${theme.font}`;
  let x = strip.x;
  for (let i = 0; i < values.length; i++) {
    const text = String(values[i]);
    const w = Math.max(22, ctx.measureText(text).width + 10);
    if (x + w > strip.x + strip.w) {
      drawLabel(scene, `+${fmt(values.length - i)}`, strip.x + strip.w, y + chipH / 2, "right", theme.muted);
      break;
    }
    const current = i === at;
    const passed = model.part === 1 && i < at;
    ctx.beginPath();
    ctx.roundRect(x, y, w, chipH, 4);
    ctx.fillStyle = current ? theme.accent : passed ? theme.inkTint : theme.surface;
    ctx.fill();
    ctx.strokeStyle = current ? theme.accent : theme.border;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = current ? theme.surface : passed ? theme.muted : theme.text;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, x + w / 2, y + chipH / 2 + 0.5);
    x += w + 4;
  }
  if (values.length === 0) drawLabel(scene, "empty", strip.x, y + chipH / 2, "left", theme.muted);
}

/** The running sum: only the reference keeps one; the others add up at the end. */
function sumAt(scene: Scene, scan: ScanState): number | undefined {
  const { model } = scene;
  if (scan.done) return model.total;
  if (model.variant !== "reference") return undefined;
  if (model.part === 2) return scene.search!.sumAfter[scan.presses]!;
  let sum = 0;
  for (let p = 0; p < scan.presses; p++) if (outcomeOf(model, p) === "new") sum += model.results[p]!;
  return sum;
}

function drawBox(scene: Scene, t: number, scan: ScanState) {
  const { ctx, theme, model, schedule, names } = scene;
  const value = sumAt(scene, scan);
  if (value === undefined) {
    drawLabel(scene, `${names.summed} is added up at the end`, scene.box.x + scene.box.w / 2, scene.box.y + scene.box.h / 2, "center", theme.muted);
    return;
  }
  const final = t >= schedule.answerAt;
  const appear = model.variant === "reference" ? 1 : ease(clamp((t - schedule.scanEnd) / REVEAL, 0, 1));
  const bump = scan.done ? clamp(1 - (t - schedule.scanEnd) / 0.4, 0, 1) : 0;
  const box = scene.box;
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
  ctx.font = `700 18px ${theme.font}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(`${names.total} = ${fmt(value)}`, cx, cy + 1);
  ctx.restore();
}

function drawHud(scene: Scene, scan: ScanState) {
  const { ctx, theme, model, names } = scene;
  ctx.textBaseline = "middle";
  ctx.font = `11px ${theme.font}`;
  ctx.fillStyle = theme.muted;
  ctx.textAlign = "left";
  const parts = [`${model.buttons.length} BUTTONS`];
  if (model.part === 1) {
    parts.push("AT MOST 3 PRESSES");
    if (scan.beat) parts.push(`${names.level.toUpperCase()} ${scan.beat.level + names.levelBase}`);
  } else {
    parts.push("4-DIGIT SCREEN");
    parts.push(`VISIT ${fmt(Math.max(0, scan.visit) + 1)} / ${fmt(model.visits.length)}`);
  }
  ctx.fillText(parts.join(" · "), PAD, HUD_Y);
}

function draw(scene: Scene, t: number) {
  const { ctx, width, height, model } = scene;
  const scan = scanAt(model, scene.schedule, t);
  ctx.clearRect(0, 0, width, height);
  drawHud(scene, scan);
  drawDisplay(scene, scan);
  drawKeypad(scene, scan);
  drawGrid(scene, scan);
  drawStrip(scene, scan);
  drawBox(scene, t, scan);
  if (scan.beat?.kind === "level") drawLevelNote(scene, scan);
  scene.status(statusAt(scene, scan));
}

/** A level starting (part 1): what the code does with its lists. */
function drawLevelNote(scene: Scene, scan: ScanState) {
  const { model, names, theme } = scene;
  const level = scan.beat!.level;
  const count = (model.levelStarts[level + 1] ?? 0) - (model.levelStarts[level] ?? 0);
  const notes: Record<string, string> = {
    "": level === 0 ? "values = {0}" : `values = the new Set: ${count} values to press`,
    arnau: `copy the unexplored entries: ${count} to press`,
    joel: level === 0 ? "currentLevel = {0}" : `currentLevel = nextLevel: ${count} values, in HashSet order`,
    reference: level === 0 ? "frontier = [0]" : `frontier = next: ${count} new values`,
  };
  const g = cellGeometry(scene);
  drawLabel(scene, `${names.level} = ${level + names.levelBase}: ${notes[model.variant] ?? ""}`, g.x0 + (scene.cols * g.cell) / 2, g.y0 + (g.rows * g.cell) / 2, "center", theme.accent, 12);
}

function statusAt(scene: Scene, scan: ScanState): string {
  const { model, names } = scene;
  if (scan.done) return `Answer: ${fmt(model.total)}`;
  const bits: string[] = [];
  if (model.part === 1 && scan.beat) bits.push(`${names.level} ${scan.beat.level + names.levelBase}`);
  if (model.part === 2) bits.push(`visit ${fmt(Math.max(0, scan.visit) + 1)} / ${fmt(model.visits.length)}`);
  if (scan.visit >= 0 && scan.beat?.kind === "visit") bits.push(`${names.value} ${fmt(model.visits[scan.visit]!.value)}`);
  const sum = sumAt(scene, scan);
  if (sum !== undefined) bits.push(`${names.total} ${fmt(sum)}`);
  return bits.join(" · ");
}

// --- player chapters, code trace and sound ------------------------------------------

function chapters(scene: Scene): Chapter[] {
  const { model, schedule, names } = scene;
  const out: Chapter[] = [];
  if (model.part === 1) {
    for (const beat of schedule.beats) if (beat.kind === "level") out.push({ label: `${names.level} ${beat.level + names.levelBase}`, start: beat.level === 0 ? 0 : beat.start });
  } else {
    out.push({ label: "First visits", start: 0 });
    if (schedule.sweepStart < schedule.scanEnd) out.push({ label: names.walk === "solutions" ? "solutions.forEach" : "Search", start: schedule.sweepStart });
  }
  out.push({ label: "Sum", start: schedule.scanEnd });
  return out;
}

/** A short view of a list of values, as the trace shows it. */
function listText(values: number[], open = "{", close = "}"): string {
  const shown = values.slice(0, 8).join(", ");
  return `${open}${shown}${values.length > 8 ? `, … (${values.length})` : ""}${close}`;
}

function trace(scene: Scene, t: number): Trace {
  const { model, schedule, names, code } = scene;
  const scan = scanAt(model, schedule, t);
  if (scan.done) return { line: code.end, vars: { [names.total]: model.total } };
  const beat = scan.beat;
  if (!beat) return { line: code.start, vars: {} };
  const levelVar = model.part === 1 ? { [names.level]: beat.level + names.levelBase } : {};
  if (beat.kind === "level") {
    // A new level first swaps the lists (Aleix's new Set, Joel's nextLevel, the reference's next), then loops.
    const line = beat.level > 0 && code.levelEnd && t - beat.start < beat.tail / 2 ? code.levelEnd : code.level!;
    return { line, vars: { ...levelVar, [names.walk]: listText(walkAt(scene, scan).values) } };
  }
  const n = model.buttons.length;
  const value = model.visits[beat.visit]!.value;
  const valueVar = { [names.value]: value };
  if (scan.inTail) {
    if (code.visitEnd) return { line: code.visitEnd, vars: { ...levelVar, ...valueVar } };
    return { line: code.visit, vars: { ...levelVar, ...valueVar } };
  }
  if (scan.stepsDone <= 0 && beat.head > 0) return { line: code.visit, vars: { ...levelVar, ...valueVar } };
  const b = Math.min(n - 1, Math.floor(scan.stepsDone));
  const frac = scan.stepsDone - b;
  const index = beat.visit * n + b;
  const button = model.buttons[b]!;
  const result = model.results[index]!;
  const outcome = outcomeOf(model, index);
  const resultVar = names.result ? { [names.result]: result } : {};
  const buttonVar = { button: buttonText(button) };
  if (!beat.detail || frac < 0.3) return { line: code.press, vars: { ...levelVar, ...valueVar, ...buttonVar } };
  if (frac < 0.6) {
    const ops = names.operands[button.kind] ?? [];
    const opVals = button.kind === "replace" ? [button.a, button.b] : [button.a];
    const opVars = Object.fromEntries(ops.map((name, i) => [name, opVals[i] ?? ""]));
    return { line: code.kinds[button.kind], vars: { [names.param]: value, ...opVars } };
  }
  const isNew = outcome === "new" || outcome === "again" || (outcome === "waiting" && model.variant === "arnau");
  // Joel's part 1 adds every result to both Sets, new or not.
  if (code.store2 && frac >= 0.8) return { line: code.store2, vars: { ...valueVar, ...resultVar } };
  if (frac < 0.8 || !isNew) return { line: code.check[outcome] ?? code.press, vars: { ...valueVar, ...resultVar } };
  return { line: code.store, vars: { ...valueVar, ...resultVar } };
}

function soundCues(model: Day5Model, schedule: Schedule): SoundCue[] {
  const cues: SoundCue[] = [];
  const n = model.buttons.length;
  for (const beat of schedule.beats) {
    if (beat.kind === "level") {
      cues.push({ at: beat.start, sound: "whoosh", gain: 0.25 });
      continue;
    }
    if (!beat.detail) {
      if (beat.visit < 400 || beat.visit % 8 === 0) cues.push({ at: beat.start, sound: "pop", gain: 0.15, pitch: scaleStep(beat.visit % 5) });
      continue;
    }
    for (let b = 0; b < n; b++) {
      const at = beat.start + beat.head + b * beat.stepDur;
      const index = beat.visit * n + b;
      const isNew = outcomeOf(model, index) === "new";
      if (isNew) cues.push({ at: at + beat.stepDur * 0.5, sound: "coin", gain: 0.6, pitch: scaleStep(Math.min(8, String(model.results[index]).length + 1)) });
      else cues.push({ at, sound: "tick", gain: 0.25, pitch: scaleStep(-1) });
    }
  }
  cues.push({ at: schedule.scanEnd, sound: "boom" });
  cues.push({ at: schedule.scanEnd, sound: "jackpot", gain: 0.9 });
  return cues.sort((a, b) => a.at - b.at);
}

// --- entry point -----------------------------------------------------------------

const countButtons = (text: string) => (text.match(/\[/g) ?? []).length;

export default defineVisualization({
  options: [
    {
      id: "version",
      label: "Input",
      choices: [
        { value: "small", label: `Sample · ${countButtons(sample)} buttons` },
        { value: "full", label: (input) => `${input.name} · ${countButtons(input.text)} buttons`, needsInput: true },
      ],
    },
  ],

  run({ canvas, ctx, width, height, input, part, variant, options, play, status, onResize, onThemeChange }) {
    const text = options.version === "full" ? input : sample;
    const model = solve(text, part, variant ?? "");
    if (model.buttons.length === 0) {
      status("No button in the input");
      return;
    }
    const schedule = createSchedule(model);
    const size = part === 1 ? 1000 : LIMIT;
    const scene: Scene = {
      ctx,
      theme: readTheme(canvas),
      model,
      schedule,
      names: namesOf(part, variant ?? ""),
      code: CODE[`${part}:${variant ?? ""}`]!,
      search: part === 2 ? createSearch(model) : undefined,
      size,
      cols: part === 1 ? 40 : 100,
      status,
      ...layout(width, height, model.buttons.length),
    };
    onResize((s) => Object.assign(scene, layout(s.width, s.height, model.buttons.length)));
    onThemeChange(() => (scene.theme = readTheme(canvas)));
    play({
      duration: schedule.duration,
      draw: (t) => draw(scene, t),
      autoSpeed: autoSpeedOf(schedule),
      chapters: chapters(scene),
      trace: (t) => trace(scene, t),
      cues: soundCues(model, schedule),
    });
  },
});
