/**
 * Day 4 solution, kept step by step so the visualization can replay it.
 *
 * Every solution tries instruction counts `k = 1, 2, …` and stops at the first
 * that fits: the printer repeats its `k` instructions, so position `i` is
 * printed by slot `i % k`, and `k` fits when no slot is asked for two
 * different known colours. Each slot keeps the first known colour that lands
 * in it, and the first later one that differs is the clash that rejects `k`.
 * Part 1 does it for every line; part 2 for all of them joined into one barcode.
 *
 * What each file does, replayed here as it is written:
 *
 * - `day4-1-aleix.ts` / `day4-2-aleix.ts`: `for (k = 1; k < code.length; k++)`,
 *   reading every `i` of the barcode, `?` included (`continue`), into a
 *   `visited` map per `k`. The last `k`, the length itself, is never tried:
 *   when nothing shorter fits it returns `code.length` without a check
 *   (`unchecked`).
 * - `day4-P-arnau.ts`: `for (size = 1; size <= barcode.length; size++)`, with
 *   `barcode.every` over every `n`, `?` included, into a `refs` array. The
 *   length itself is tried (and always fits); an empty barcode returns 0.
 * - `day4-1-joel.java`: the same loop as Arnau's (`patternLength <= barcodeLength`),
 *   reading every `charIndex` into a `char[] pattern`; blank lines are filtered out.
 * - `day4-2-joel.java`: first copies the positions and colours of the known
 *   colours (`knownIndices`, `knownValues`), then for every `patternLength`
 *   up to the length reads only those (`known`), into one `patternTracker`
 *   it resets afterwards. Its loop never sees a `?`.
 * - `day4-P-reference.ts`: `for (k = 1; k < length; k++)` and returns the length
 *   unchecked, like Aleix's. Each `k` is first screened on neighbours
 *   `(i, i + k)` (`clashesWithNeighbour`, every `i` up to `length - k`), which
 *   stops at the first two known colours that differ; only a `k` that passes
 *   gets the full check (`fitsEverySlot`, every `i`).
 */
import type { Part } from "../../domain/day";

export const UNKNOWN = "?";

export interface Clash {
  /** Position of the colour already there: the slot's first known one, or `i` for the reference's screen. */
  first: number;
  /** Position of the colour that clashes with it. */
  at: number;
}

/** One `k` tried on a barcode. */
export interface Try {
  k: number;
  /** Reference only: neighbour pairs `(i, i + k)` the screen read, the clashing one included. */
  screen: number;
  /** Clash the screen found, so the full check never ran. */
  screenClash?: Clash;
  /**
   * Passes of the full check's loop, the clashing one included: positions for
   * every file but Joel's part 2, whose loop reads `known` entries.
   */
  reads: number;
  /** Slots the full check filled before it stopped (what Joel's part 2 resets afterwards). */
  filled: number;
  /** Clash the full check found. */
  clash?: Clash;
  fits: boolean;
}

/** One barcode solved. */
export interface Run {
  /** The barcode as the code sees it. */
  code: string;
  tries: Try[];
  /** Aleix's and the reference's loops stop below the length: no `k` fitted, and the length is returned unchecked. */
  unchecked: boolean;
  answer: number;
}

export interface Day4Model {
  part: Part;
  /** The solution file replayed: "" for the main one, otherwise its variant. */
  variant: string;
  runs: Run[];
  /** Part 1: the sum of the answers. Part 2: the only barcode's answer. */
  total: number;
  /** Joel's part 2: positions of the known colours, in the order its loop reads them (`knownIndices`). */
  known?: Int32Array;
}

/** The barcodes a file sees in the input (normalized: `\n` line endings, no trailing newline). */
export function parseBarcodes(input: string, part: Part, variant = ""): string[] {
  if (part === 2) {
    // Aleix's `split('\n').join('')`, Arnau's `trim().replace(/\r?\n/g, "")`,
    // Joel's whitespace-skipping reader and the reference's line-break removal agree here.
    return [variant === "arnau" ? input.trim().replace(/\r?\n/g, "") : input.split("\n").join("")];
  }
  if (variant === "arnau") return input.trim().split(/\r?\n/);
  // Joel's `.filter(line -> !line.isBlank())`.
  if (variant === "joel") return input.split("\n").filter((line) => line.trim() !== "");
  return input.split("\n");
}

/** Whether the loop tries `k` equal to the length (Arnau's and Joel's `<=`) or stops below it. */
const triesFullLength = (variant: string) => variant === "arnau" || variant === "joel";

/** Positions the full check's loop reads, in its order: every one, or only the known ones (Joel's part 2). */
export function knownPositions(code: string): Int32Array {
  const known: number[] = [];
  for (let i = 0; i < code.length; i++) if (code[i] !== UNKNOWN) known.push(i);
  return Int32Array.from(known);
}

/** The full check of `k`: how many passes the loop makes and the clash that stops it, if any. */
export function fullCheck(code: string, k: number, positions?: Int32Array): { reads: number; filled: number; clash?: Clash } {
  const firstOf = new Int32Array(k).fill(-1);
  const passes = positions ? positions.length : code.length;
  let filled = 0;
  for (let s = 0; s < passes; s++) {
    const i = positions ? positions[s]! : s;
    const color = code[i]!;
    if (color === UNKNOWN) continue;
    const slot = i % k;
    const first = firstOf[slot]!;
    if (first < 0) {
      firstOf[slot] = i;
      filled++;
    } else if (code[first] !== color) return { reads: s + 1, filled, clash: { first, at: i } };
  }
  return { reads: passes, filled };
}

/** The reference's screen: neighbours `(i, i + k)` in order, up to the first two known colours that differ. */
export function screen(code: string, k: number): { screen: number; clash?: Clash } {
  for (let i = 0; i + k < code.length; i++) {
    const a = code[i]!;
    const b = code[i + k]!;
    if (a !== b && a !== UNKNOWN && b !== UNKNOWN) return { screen: i + 1, clash: { first: i, at: i + k } };
  }
  return { screen: Math.max(0, code.length - k) };
}

export function solveBarcode(code: string, variant = "", known?: Int32Array): Run {
  const n = code.length;
  const last = triesFullLength(variant) ? n : n - 1;
  const tries: Try[] = [];
  for (let k = 1; k <= last; k++) {
    if (variant === "reference") {
      const screened = screen(code, k);
      if (screened.clash) {
        tries.push({ k, screen: screened.screen, screenClash: screened.clash, reads: 0, filled: 0, fits: false });
        continue;
      }
      const checked = fullCheck(code, k);
      tries.push({ k, screen: screened.screen, reads: checked.reads, filled: checked.filled, clash: checked.clash, fits: !checked.clash });
    } else {
      const checked = fullCheck(code, k, known);
      tries.push({ k, screen: 0, reads: checked.reads, filled: checked.filled, clash: checked.clash, fits: !checked.clash });
    }
    if (tries.at(-1)!.fits) return { code, tries, unchecked: false, answer: k };
  }
  // Arnau's `return 0` (only reached by an empty barcode), Joel's and the others' length.
  return { code, tries, unchecked: !triesFullLength(variant), answer: variant === "arnau" ? 0 : n };
}

export function solve(input: string, part: Part, variant = ""): Day4Model {
  const barcodes = parseBarcodes(input, part, variant);
  if (part === 2 && variant === "joel") {
    const code = barcodes[0]!;
    const known = knownPositions(code);
    // `if (barcode.isEmpty()) return 0;` before anything else.
    const run = code.length === 0 ? { code, tries: [], unchecked: false, answer: 0 } : solveBarcode(code, variant, known);
    return { part, variant, runs: [run], total: run.answer, known };
  }
  const runs = barcodes.map((code) => solveBarcode(code, variant));
  const total = part === 1 ? runs.reduce((sum, run) => sum + run.answer, 0) : runs[0]!.answer;
  return { part, variant, runs, total };
}

/**
 * The slot colours (`visited`, `refs`, `pattern`, `patternTracker`, `slots`)
 * after the full check's first `passes` passes: each slot's first known colour,
 * or `?` while it has none.
 */
export function slotsAfter(code: string, k: number, passes: number, positions?: Int32Array): string[] {
  const slots: string[] = new Array(k).fill(UNKNOWN);
  for (let s = 0; s < passes; s++) {
    const i = positions ? positions[s]! : s;
    const color = code[i]!;
    if (color !== UNKNOWN && slots[i % k] === UNKNOWN) slots[i % k] = color;
  }
  return slots;
}

/**
 * The slots in the order the full check's first `passes` passes filled them:
 * the insertion order of Aleix's `visited` Map, and Joel's `modifiedInThisRound`.
 */
export function slotFillOrder(code: string, k: number, passes: number, positions?: Int32Array): number[] {
  const seen = new Uint8Array(k);
  const order: number[] = [];
  for (let s = 0; s < passes; s++) {
    const i = positions ? positions[s]! : s;
    if (code[i] === UNKNOWN || seen[i % k]) continue;
    seen[i % k] = 1;
    order.push(i % k);
  }
  return order;
}

/**
 * Work each `k` costs, in passes of the loops the file writes: the full
 * check's (and the reference's screen), plus Joel's part 2 resetting the
 * slots it filled. Joel's part 2 also reads the barcode once first (`head`).
 */
export function costs(model: Day4Model): { head: number; perTry: number[][] } {
  const joel2 = model.known !== undefined;
  return {
    head: joel2 ? model.runs[0]!.code.length : 0,
    perTry: model.runs.map((run) => run.tries.map((t) => t.screen + t.reads + (joel2 ? t.filled : 0))),
  };
}
