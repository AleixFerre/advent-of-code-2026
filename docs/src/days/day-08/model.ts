/**
 * Day 8, solved step by step the way each solution file does it, so the
 * visualization can replay any instant. Pure: no DOM.
 *
 * The string grows by blocks: after the seed (block 0, `n` letters), step N
 * appends block N, the N letters from the Nth one on, reversed. So every
 * letter past the seed is a copy of an earlier one, and the files split in
 * two families: the ones that build the string and the ones that follow a
 * position back to the seed.
 *
 * Building (part 1):
 * - `day8-1-aleix.ts` (`buildAleix`): `final` starts as the seed; while
 *   `final.length < finalLength` (`start + length`, one letter more than the
 *   password needs), appends `final.slice(i - 1, i + i - 1)` split into
 *   letters, `toReversed` and joined. Prints `final.slice(start - 1, start + length - 1)`.
 * - `day8-1-joel.java` (`buildJoel`): a `StringBuilder sb`; while
 *   `sb.length() < requiredLength` (`passwordStart + passwordLength - 1`),
 *   checks `endIndex <= sb.length()` (always true, so the fallback `else`
 *   never runs), then `substring`, `new StringBuilder(segment).reverse()` and
 *   `append`. Prints "Extracted Password: " and the `substring` of the window.
 *
 * Following a position back (both parts):
 * - `day8-1-arnau.ts` / `day8-2-arnau.ts` (`chainArnau`): `findOriginalLeter(n)`
 *   on a 1-based `n` returns `n-1` inside the seed; otherwise takes the float
 *   `inverseTriangularNumber(n - L - 1)`, its `Math.trunc` as the block,
 *   `reminder = trunc(frac × (aprox + 1)) - 1` and recurses on
 *   `truncAprox*2 - reminder`. Part 2 adds 100000000000000 to the start.
 * - `day8-1-reference.ts` / `day8-2-reference.ts` (`chainReference`): a
 *   0-based `position`; while it is past the seed, `sourceOf(position - seed.length)`:
 *   a `Math.sqrt` guess of the block, corrected by the two `while` loops
 *   against the exact `triangle`, then `2 * step - 2 - offsetInBlock`.
 *   Part 2 adds `START_SHIFT` (1e14).
 * - `day8-2-aleix.ts` (`chainAleix`): `letraEn(p)` on a 1-based `p`: while
 *   `p > n`, `k = 1` and `while (fin(k, n) < p) k++`, a linear search of the
 *   block from the first one on every jump (about 14 million `k++` for the
 *   first jump down from 1e14), then `j = p - fin(k - 1, n)` and `q = 2k - j`.
 *   The model finds the same `k` arithmetically and counts the `k++`.
 */
import type { Part } from "../../domain/day";

export interface Puzzle {
  seed: string;
  start: number;
  length: number;
}

// --- each file's parsing ---------------------------------------------------------

/** `day8-*-aleix.ts`: `.split('\n').map(l => l.split(': ')[1])`, then the three lines in order. */
export function parseAleix(text: string): Puzzle {
  const lines = text.split("\n").map((l) => l.split(": ")[1]);
  return { seed: lines[0] ?? "", start: Number(lines[1]), length: Number(lines[2]) };
}

/** `day8-*-arnau.ts`: trimmed, split on lines, then on spaces. The part 2 offset is added by the caller. */
export function parseArnau(text: string): Puzzle {
  const input = text.trim().split("\n");
  return { seed: input[0]?.split(" ")[1] ?? "", start: Number(input[1]?.split(" ")[2]), length: Number(input[2]?.split(" ")[2]) };
}

/** `day8-1-joel.java`: `key: value` lines, keys matched with a `switch`. */
export function parseJoel(text: string): Puzzle {
  let seed = "";
  let start = NaN;
  let length = NaN;
  for (const line of text.split("\n")) {
    if (line.trim() === "") continue;
    const at = line.indexOf(":");
    if (at < 0) continue;
    const key = line.slice(0, at).trim();
    const value = line.slice(at + 1).trim();
    if (key === "Seed") seed = value;
    else if (key === "Password start") start = parseInt(value, 10);
    else if (key === "Password length") length = parseInt(value, 10);
  }
  return { seed, start, length };
}

/** `day8-*-reference.ts`: one regex over the whole input. */
export function parseReference(text: string): Puzzle {
  const match = /Seed: (\w+)\s+Password start: (\d+)\s+Password length: (\d+)/.exec(text);
  if (!match) throw new Error("Unexpected input");
  return { seed: match[1]!, start: Number(match[2]), length: Number(match[3]) };
}

// --- the blocks ------------------------------------------------------------------

export const triangle = (n: number) => (n * (n + 1)) / 2;

/**
 * Where a 1-based position sits: block 0 is the seed (`col` 0..n-1), block
 * N ≥ 1 the N letters step N appended (`col` 0..N-1). Exact integers.
 */
export function blockOf(position: number, n: number): { block: number; col: number } {
  if (position <= n) return { block: 0, col: position - 1 };
  const m = position - n - 1;
  let k = Math.floor((Math.sqrt(8 * m + 1) - 1) / 2);
  while (triangle(k) > m) k--;
  while (triangle(k + 1) <= m) k++;
  return { block: k + 1, col: m - triangle(k) };
}

// --- building the string (part 1, Aleix and Joel) ----------------------------------

export interface BuildStep {
  /** Aleix's `i`, Joel's `step`: the step number N. */
  i: number;
  /** 0-based slice start (`i - 1`, `startIndex`) and end (`i + i - 1`, `endIndex`). */
  from: number;
  to: number;
  /** Length of the string when the step starts. */
  before: number;
  /** The letters the slice really returns, in string order. */
  segment: string;
  /** Joel only: the `else` (fallback) branch ran because `endIndex > sb.length()`. */
  fallback: boolean;
}

export interface BuildModel {
  kind: "build";
  file: "aleix" | "joel";
  puzzle: Puzzle;
  /** Aleix's `finalLength` (`start + length`), Joel's `requiredLength` (`passwordStart + passwordLength - 1`). */
  target: number;
  steps: BuildStep[];
  /** The string when the loop ends. */
  final: string;
  answer: string;
  /** What the file prints. */
  printed: string;
}

/** `day8-1-aleix.ts`. */
export function buildAleix(text: string): BuildModel {
  const puzzle = parseAleix(text);
  const { seed, start, length } = puzzle;
  let final = seed;
  const finalLength = start + length;
  const steps: BuildStep[] = [];
  let i = 1;
  while (final.length < finalLength) {
    const segment = final.slice(i - 1, i + i - 1);
    steps.push({ i, from: i - 1, to: i + i - 1, before: final.length, segment, fallback: false });
    final += [...segment].reverse().join("");
    i++;
    if (steps.length > 1e5) break;
  }
  const answer = final.slice(start - 1, start + length - 1);
  return { kind: "build", file: "aleix", puzzle, target: finalLength, steps, final, answer, printed: answer };
}

/** `day8-1-joel.java`. */
export function buildJoel(text: string): BuildModel {
  const puzzle = parseJoel(text);
  const { seed, start: passwordStart, length: passwordLength } = puzzle;
  let sb = seed;
  const requiredLength = passwordStart + passwordLength - 1;
  const steps: BuildStep[] = [];
  let step = 1;
  while (sb.length < requiredLength) {
    const startIndex = step - 1;
    const endIndex = startIndex + step;
    const fallback = !(endIndex <= sb.length);
    const segment = fallback ? sb.slice(startIndex) : sb.slice(startIndex, endIndex);
    steps.push({ i: step, from: startIndex, to: fallback ? sb.length : endIndex, before: sb.length, segment, fallback });
    sb += [...segment].reverse().join("");
    step++;
    if (steps.length > 1e5) break;
  }
  const answer = sb.slice(passwordStart - 1, passwordStart - 1 + passwordLength);
  return { kind: "build", file: "joel", puzzle, target: requiredLength, steps, final: sb, answer, printed: `Extracted Password: ${answer}` };
}

// --- following positions back (Arnau, the reference, Aleix's part 2) ----------------

/** `letraEn`'s loop body: `k` found by `while (fin(k, n) < p) k++`. */
export interface AleixHop {
  kind: "aleix";
  p: number;
  /** The block found; the inner loop ran `k - 1` times `k++` and checked `fin(k, n) < p` `k` times. */
  k: number;
  /** `fin(k - 1, n)`. */
  finPrev: number;
  j: number;
  q: number;
}

/** One call of `findOriginalLeter` past the seed. */
export interface ArnauHop {
  kind: "arnau";
  n: number;
  /** `n-originalSequenceLength-1`, the argument of `inverseTriangularNumber`. */
  arg: number;
  aproxLeterPos: number;
  truncAprox: number;
  reminder: number;
  leterPos: number;
}

/** One `sourceOf(position - seed.length)`. */
export interface ReferenceHop {
  kind: "reference";
  position: number;
  appended: number;
  /** `Math.floor((Math.sqrt(8 * appended + 1) - 1) / 2)`. */
  guess: number;
  /** Times `previous--` and `previous++` ran. */
  down: number;
  up: number;
  step: number;
  offsetInBlock: number;
  source: number;
}

export type Hop = AleixHop | ArnauHop | ReferenceHop;

export interface Chain {
  /** Which letter of the password, from 0. */
  index: number;
  /** The code's own position value: 1-based (`p`, `n`) or 0-based (`position`). */
  from: number;
  hops: Hop[];
  /** The code's position once inside the seed. */
  end: number;
  /** Index into the seed the file reads (`seed[p - 1]`, `sequence[...]`, `seed.charAt(position)`). */
  seedIndex: number;
  /** What the file appends: the letter, or "undefined" for a read outside the seed. */
  letter: string;
}

export interface ChainModel {
  kind: "chain";
  file: "aleix" | "arnau" | "reference";
  part: Part;
  puzzle: Puzzle;
  /** What the file adds to the start: 0 or 100000000000000. */
  shift: number;
  /** The code's positions are 1-based (Aleix, Arnau) or 0-based (the reference). */
  oneBased: boolean;
  chains: Chain[];
  answer: string;
  printed: string;
}

/** A hop's position before and after it, as the code holds them. */
export function hopFrom(h: Hop): number {
  return h.kind === "aleix" ? h.p : h.kind === "arnau" ? h.n : h.position;
}
export function hopTo(h: Hop): number {
  return h.kind === "aleix" ? h.q : h.kind === "arnau" ? h.leterPos : h.source;
}

const MAX_HOPS = 500;

export const PUZZLE_SHIFT = 100000000000000;

/** `day8-1-arnau.ts` (part 1) and `day8-2-arnau.ts` (part 2, start + 100000000000000). */
export function chainArnau(text: string, part: Part): ChainModel {
  const puzzle = parseArnau(text);
  const shift = part === 2 ? PUZZLE_SHIFT : 0;
  const sequence = puzzle.seed;
  const start = puzzle.start + shift;
  const length = puzzle.length;
  const inverseTriangularNumber = (n: number) => (Math.sqrt(n * 8 + 1) - 1) / 2;
  const chains: Chain[] = [];
  let solution = "";
  for (let i = start; i < length + start; i++) {
    const hops: ArnauHop[] = [];
    let n = i;
    const L = sequence.length;
    while (!(n <= L) && hops.length < MAX_HOPS) {
      const aproxLeterPos = inverseTriangularNumber(n - L - 1);
      const truncAprox = Math.trunc(aproxLeterPos);
      const reminder = Math.trunc((aproxLeterPos - truncAprox) * (aproxLeterPos + 1)) - 1;
      const leterPos = truncAprox * 2 - reminder;
      hops.push({ kind: "arnau", n, arg: n - L - 1, aproxLeterPos, truncAprox, reminder, leterPos });
      n = leterPos;
    }
    const seedIndex = n - 1;
    const letter = `${sequence[seedIndex]}`;
    solution += letter;
    chains.push({ index: i - start, from: i, hops, end: n, seedIndex, letter });
  }
  return { kind: "chain", file: "arnau", part, puzzle, shift, oneBased: true, chains, answer: solution, printed: solution };
}

/** `day8-1-reference.ts` (part 1) and `day8-2-reference.ts` (part 2, start + START_SHIFT). */
export function chainReference(text: string, part: Part): ChainModel {
  const puzzle = parseReference(text);
  const shift = part === 2 ? PUZZLE_SHIFT : 0;
  const { seed, length } = puzzle;
  const firstPosition = puzzle.start + shift - 1;
  const chains: Chain[] = [];
  for (let i = 0; i < length; i++) {
    let position = firstPosition + i;
    const hops: ReferenceHop[] = [];
    while (position >= seed.length && hops.length < MAX_HOPS) {
      const appended = position - seed.length;
      const guess = Math.floor((Math.sqrt(8 * appended + 1) - 1) / 2);
      let previous = guess;
      let down = 0;
      let up = 0;
      while (triangle(previous) > appended) {
        previous--;
        down++;
      }
      while (triangle(previous + 1) <= appended) {
        previous++;
        up++;
      }
      const step = previous + 1;
      const offsetInBlock = appended - triangle(step - 1);
      const source = 2 * step - 2 - offsetInBlock;
      hops.push({ kind: "reference", position, appended, guess, down, up, step, offsetInBlock, source });
      position = source;
    }
    chains.push({ index: i, from: firstPosition + i, hops, end: position, seedIndex: position, letter: seed.charAt(position) });
  }
  const answer = chains.map((c) => c.letter).join("");
  return { kind: "chain", file: "reference", part, puzzle, shift, oneBased: false, chains, answer, printed: answer };
}

/** `fin(k, n)` of `day8-2-aleix.ts`: where block k ends (block 0 is the seed). */
export const fin = (k: number, n: number) => n + (k * (k + 1)) / 2;

/** The `k` that `let k = 1; while (fin(k, n) < p) k++;` stops at, found without the loop. */
export function linearSearchK(p: number, n: number): number {
  let k = Math.max(1, Math.ceil((Math.sqrt(8 * Math.max(0, p - n) + 1) - 1) / 2));
  while (k > 1 && !(fin(k - 1, n) < p)) k--;
  while (fin(k, n) < p) k++;
  return k;
}

/** `day8-2-aleix.ts`. */
export function chainAleix(text: string): ChainModel {
  const puzzle = parseAleix(text);
  const seed = puzzle.seed;
  const start = puzzle.start + PUZZLE_SHIFT;
  const length = puzzle.length;
  const n = seed.length;
  const chains: Chain[] = [];
  let password = "";
  for (let p0 = start; p0 < start + length; p0++) {
    let p = p0;
    const hops: AleixHop[] = [];
    while (p > n && hops.length < MAX_HOPS) {
      const k = linearSearchK(p, n);
      const finPrev = fin(k - 1, n);
      const j = p - finPrev;
      const q = 2 * k - j;
      hops.push({ kind: "aleix", p, k, finPrev, j, q });
      p = q;
    }
    const letter = `${seed[p - 1]}`;
    password += letter;
    chains.push({ index: p0 - start, from: p0, hops, end: p, seedIndex: p - 1, letter });
  }
  return { kind: "chain", file: "aleix", part: 2, puzzle, shift: PUZZLE_SHIFT, oneBased: true, chains, answer: password, printed: password };
}

// --- dispatch ----------------------------------------------------------------------

export type Day8Model = BuildModel | ChainModel;

/** The model of the file shown for `part` and `variant` ("" for Aleix's). */
export function solve(text: string, part: Part, variant: string): Day8Model {
  if (variant === "arnau") return chainArnau(text, part);
  if (variant === "reference") return chainReference(text, part);
  if (part === 1) return variant === "joel" ? buildJoel(text) : buildAleix(text);
  return chainAleix(text);
}

/** A chain's positions, 1-based, from the password letter down to the seed. */
export function chainPositions(model: ChainModel, chain: Chain): number[] {
  const shift = model.oneBased ? 0 : 1;
  return [chain.from + shift, ...chain.hops.map((h) => hopTo(h) + shift)];
}
