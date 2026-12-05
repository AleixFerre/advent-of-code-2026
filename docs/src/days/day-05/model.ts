/**
 * Day 5 solution, kept press by press so the visualization can replay it.
 *
 * Every button is a function of the displayed value, so every solution walks
 * the values it can reach from 0, pressing each one through every button in
 * input order (a "visit"). What it does with each result, which values it
 * visits again and in which order, and what it adds up at the end is where
 * the files differ, and each is replayed here as it is written:
 *
 * Part 1 (at most three presses):
 * - `day5-1-aleix.ts`: `values` starts as {0} and is replaced `PRESSES` (3)
 *   times by `new Set([...values].flatMap(...))`: every value of the level
 *   (Set insertion order), through every button. A result already in the new
 *   level is a no-op (`dup`). Only the last `values` is summed: the values
 *   of exactly three presses.
 * - `day5-1-arnau.ts`: `solutions` maps each number to an explored flag.
 *   Three times, the unexplored entries are copied out
 *   (`[...solutions].filter(a=>!a[1])`, Map insertion order) and pressed; a
 *   result the Map lacks is set to `false` (`new`), one it has is left
 *   (`seen`), and the entry is then marked `true`. Every key is summed.
 * - `day5-1-joel.java`: for `depth` 1 to 3, every `currentVal` of
 *   `currentLevel` (a `HashSet<Long>`, so in Java's hash order, see
 *   `javaHashSetOrder`) through every button into a new `nextLevel`, and into
 *   `allReachedNumbers`. A result can be new to both (`new`), new to
 *   `nextLevel` but reached before (`again`, so it is pressed again next
 *   level), or already in `nextLevel` (`dup`). `allReachedNumbers` is summed.
 * - `day5-1-reference.ts`: a breadth-first search three levels deep:
 *   `frontier` values through every button, a result in `seen` is skipped
 *   (`seen`), a new one goes to `sum` and `next` (`new`).
 *
 * Part 2 (any number of presses, values up to four digits): all four are a
 * breadth-first search from 0 and visit the values in the same order (the
 * order they were found); they differ in their checks:
 * - `day5-2-aleix.ts`: `next < LIMIT && !reachable.has(next)`: `over`, `seen` or `new`.
 * - `day5-2-arnau.ts`: `!exploredSolutions.has(result) && result < maxNumber`,
 *   explored first: `explored`, `over`, then `solutions.add(result)`, which
 *   does nothing for a number already waiting in `solutions` (`waiting`) and
 *   adds it otherwise (`new`).
 * - `day5-2-joel.java`: `nextVal <= MAX_DISPLAY_VALUE`, then `!visited.contains(nextVal)`.
 * - `day5-2-reference.ts`: `next >= LIMIT || seen[next]`, limit first.
 */
import type { Part } from "../../domain/day";

export type Kind = "append" | "multiply" | "divide" | "replace" | "oct" | "bksp";

export interface Button {
  /** The text between the brackets, e.g. `*9` or `1->9`. */
  label: string;
  kind: Kind;
  /** The operand: the digits appended, the factor, the divisor, or what is replaced. */
  a: string;
  /** What a replacement writes. */
  b: string;
}

/** What the code did with a result. */
export const OUTCOMES = ["new", "seen", "dup", "again", "over", "explored", "waiting"] as const;
export type Outcome = (typeof OUTCOMES)[number];
const CODE_OF = Object.fromEntries(OUTCOMES.map((o, i) => [o, i])) as Record<Outcome, number>;

/** One value pressed through every button. */
export interface Visit {
  value: number;
  /** Part 1: the level (Aleix's `press`, Arnau's `i`, Joel's `depth - 1`, the reference's `press`). Part 2: 0. */
  level: number;
}

export interface Day5Model {
  part: Part;
  /** The solution file replayed: "" for the main one, otherwise its variant. */
  variant: string;
  buttons: Button[];
  visits: Visit[];
  /** Press `v * buttons.length + b` is visit `v` through button `b`: its result and outcome. */
  results: Float64Array;
  outcomes: Uint8Array;
  /** Part 1: the index of the first visit of each level, and one past the last. */
  levelStarts: number[];
  /** What the code adds up at the end, in the order it holds them. */
  summed: number[];
  total: number;
  /** Joel's part 1: the order Java's `HashSet` hands each level's values out in, if a tree bin made it approximate. */
  approximate?: boolean;
}

/** The buttons as every file sees them on the site's inputs (one line, single spaces). */
export function parseButtons(input: string): Button[] {
  const buttons: Button[] = [];
  for (const [, label] of input.matchAll(/\[(.*?)\]/g)) {
    const text = label!;
    if (text.startsWith("*")) buttons.push({ label: text, kind: "multiply", a: text.slice(1), b: "" });
    else if (text.startsWith("/")) buttons.push({ label: text, kind: "divide", a: text.slice(1), b: "" });
    else if (text.includes("->")) {
      const [a = "", b = ""] = text.split("->");
      buttons.push({ label: text, kind: "replace", a, b });
    } else if (text === "oct" || text === "bksp") buttons.push({ label: text, kind: text, a: "", b: "" });
    else buttons.push({ label: text, kind: "append", a: text, b: "" });
  }
  return buttons;
}

/** What a button shows after it is pressed on `value` (every file agrees on one-digit operands). */
export function press(button: Button, value: number): number {
  switch (button.kind) {
    case "append":
      return value === 0 ? Number(button.a) : Number(String(value) + button.a);
    case "multiply":
      return value * Number(button.a);
    case "divide":
      return Math.floor(value / Number(button.a));
    case "replace":
      return Number(String(value).replaceAll(button.a, button.b));
    case "oct":
      return Number(value.toString(8));
    case "bksp":
      return Math.floor(value / 10);
  }
}

/** Part 2: values from here up don't fit the screen. */
export const LIMIT = 10_000;

/** Records the visits and presses of a run. */
class Recorder {
  readonly visits: Visit[] = [];
  private readonly results: number[] = [];
  private readonly outcomes: number[] = [];
  constructor(readonly buttons: Button[]) {}

  /** Presses `value` through every button; `decide` says what the code does with each result. */
  visit(value: number, level: number, decide: (result: number) => Outcome) {
    this.visits.push({ value, level });
    for (const button of this.buttons) {
      const result = press(button, value);
      this.results.push(result);
      this.outcomes.push(CODE_OF[decide(result)]);
    }
  }

  finish(part: Part, variant: string, levelStarts: number[], summed: number[], approximate?: boolean): Day5Model {
    return {
      part,
      variant,
      buttons: this.buttons,
      visits: this.visits,
      results: Float64Array.from(this.results),
      outcomes: Uint8Array.from(this.outcomes),
      levelStarts,
      summed,
      total: summed.reduce((sum, v) => sum + v, 0),
      approximate,
    };
  }
}

const PRESSES = 3;

function aleix1(rec: Recorder): Day5Model {
  let values = [0];
  const levelStarts: number[] = [];
  for (let press = 0; press < PRESSES; press++) {
    levelStarts.push(rec.visits.length);
    const next = new Set<number>();
    for (const value of values) {
      rec.visit(value, press, (result) => {
        if (next.has(result)) return "dup";
        next.add(result);
        return "new";
      });
    }
    values = [...next];
  }
  levelStarts.push(rec.visits.length);
  return rec.finish(1, "", levelStarts, values);
}

function arnau1(rec: Recorder): Day5Model {
  const solutions = new Map<number, boolean>([[0, false]]);
  const levelStarts: number[] = [];
  for (let i = 0; i < PRESSES; i++) {
    levelStarts.push(rec.visits.length);
    for (const [value] of [...solutions].filter((a) => !a[1])) {
      rec.visit(value, i, (result) => {
        if (solutions.has(result)) return "seen";
        solutions.set(result, false);
        return "new";
      });
      solutions.set(value, true);
    }
  }
  levelStarts.push(rec.visits.length);
  return rec.finish(1, "arnau", levelStarts, [...solutions.keys()]);
}

function joel1(rec: Recorder): Day5Model {
  const all = new Set<number>([0]);
  let currentLevel = [0];
  let approximate = false;
  const levelStarts: number[] = [];
  for (let depth = 1; depth <= PRESSES; depth++) {
    levelStarts.push(rec.visits.length);
    const nextLevel: number[] = [];
    const inNext = new Set<number>();
    for (const currentVal of currentLevel) {
      rec.visit(currentVal, depth - 1, (result) => {
        if (inNext.has(result)) return "dup";
        inNext.add(result);
        nextLevel.push(result);
        if (all.has(result)) return "again";
        all.add(result);
        return "new";
      });
    }
    const order = javaHashSetOrder(nextLevel);
    approximate ||= order.approximate;
    currentLevel = order.keys;
  }
  levelStarts.push(rec.visits.length);
  return rec.finish(1, "joel", levelStarts, [...all], approximate);
}

function reference1(rec: Recorder): Day5Model {
  const seen = new Set([0]);
  const summed = [0];
  let frontier = [0];
  const levelStarts: number[] = [];
  for (let press = 0; press < PRESSES && frontier.length > 0; press++) {
    levelStarts.push(rec.visits.length);
    const next: number[] = [];
    for (const value of frontier) {
      rec.visit(value, press, (result) => {
        if (seen.has(result)) return "seen";
        seen.add(result);
        summed.push(result);
        next.push(result);
        return "new";
      });
    }
    frontier = next;
  }
  levelStarts.push(rec.visits.length);
  return rec.finish(1, "reference", levelStarts, summed);
}

/** Part 2: the same breadth-first search for every file, each with its own checks. */
function search2(rec: Recorder, variant: string): Day5Model {
  /** Where each found value sits in the queue (the order it is visited in), -1 while not found. */
  const position = new Int32Array(LIMIT).fill(-1);
  const queue = [0];
  position[0] = 0;
  for (let head = 0; head < queue.length; head++) {
    rec.visit(queue[head]!, 0, (result) => {
      const at = result < LIMIT ? position[result]! : -1;
      if (variant === "arnau") {
        // `!exploredSolutions.has(result) && result < maxNumber`, then `solutions.add(result)`.
        // The values before `head` are explored; `head` itself only joins them after its
        // presses, so it is still waiting in `solutions`, like the rest of the queue.
        if (at >= 0 && at < head) return "explored";
        if (result >= LIMIT) return "over";
        if (at >= head) return "waiting";
      } else {
        if (result >= LIMIT) return "over";
        if (at >= 0) return "seen";
      }
      position[result] = queue.length;
      queue.push(result);
      return "new";
    });
  }
  return rec.finish(2, variant, [0, rec.visits.length], queue);
}

export function solve(input: string, part: Part, variant = ""): Day5Model {
  const rec = new Recorder(parseButtons(input));
  if (part === 2) return search2(rec, variant);
  if (variant === "arnau") return arnau1(rec);
  if (variant === "joel") return joel1(rec);
  if (variant === "reference") return reference1(rec);
  return aleix1(rec);
}

/**
 * The order a `java.util.HashSet<Long>` filled by `add` in this order hands its
 * values out in (OpenJDK 8 to 21). `Long.hashCode` of a value below 2^31 is
 * the value itself, and `hash()` folds the high half down (`h ^ h >>> 16`); a
 * value goes to bin `hash & (capacity - 1)`, appended at the bin's tail. The
 * table starts at 16 bins and doubles when the size passes 0.75 × capacity
 * after an insertion, or when a new value is the 9th of its bin while the
 * table has fewer than 64 bins. A resize splits every bin keeping its order,
 * so iteration is by bin, then by insertion. (A 9th value in a bin of a
 * 64-bin table would make it a tree, which reorders it: flagged as approximate.)
 */
export function javaHashSetOrder(added: readonly number[]): { keys: number[]; approximate: boolean } {
  const spread = (v: number) => {
    const h = v | 0;
    return h ^ (h >>> 16);
  };
  const keys: number[] = [];
  const seen = new Set<number>();
  let capacity = 0;
  let approximate = false;
  for (const value of added) {
    if (seen.has(value)) continue;
    if (capacity === 0) capacity = 16;
    const bin = spread(value) & (capacity - 1);
    const inBin = keys.reduce((n, k) => n + ((spread(k) & (capacity - 1)) === bin ? 1 : 0), 0);
    seen.add(value);
    keys.push(value);
    if (inBin >= 8) {
      if (capacity < 64) capacity *= 2;
      else approximate = true;
    }
    if (keys.length > capacity * 0.75) capacity *= 2;
  }
  const order = keys.map((k, i) => ({ k, i, bin: spread(k) & (capacity - 1) }));
  order.sort((x, y) => x.bin - y.bin || x.i - y.i);
  return { keys: order.map((o) => o.k), approximate };
}

/** The outcome of press `index`. */
export const outcomeOf = (model: Day5Model, index: number): Outcome => OUTCOMES[model.outcomes[index]!]!;
