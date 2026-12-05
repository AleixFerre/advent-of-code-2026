import { describe, expect, test } from "bun:test";
import { randomInput } from "../../domain/input";
import type { Seed } from "../../domain/random";
import generator, { SHAPE } from "./generator";
import { costs, slotFillOrder, solve, type Day4Model } from "./model";
import sample from "./sample.txt?raw";
import sample2 from "./sample-2.txt?raw";

const generate = (seed: Seed) => randomInput(generator, seed).text;

const SEEDS = ["a", "k3x9q", "zzzzz", "00000", "hello"];

// --- the solution files, minus the file reading, instrumented to log every k they try --------------
// `log` gets one entry per k: [k, passes of the inner loop, (reference) screen passes].

type Log = [k: number, reads: number, screen: number][];

/** `day-4/day4-1-aleix.ts` and `day4-2-aleix.ts`'s getMinimumInstructions. */
function aleix(code: string, log: Log): number {
  outer: for (let k = 1; k < code.length; k++) {
    const visited = new Map<number, string>();
    log.push([k, 0, 0]);
    for (let i = 0; i < code.length; i++) {
      log.at(-1)![1]++;
      const codeIndex = i % k;
      if (code[i] === "?") continue;
      if (!visited.has(codeIndex)) {
        visited.set(codeIndex, code[i]!);
        continue;
      }
      const currentLetterToCheckWith = visited.get(codeIndex)!;
      if (currentLetterToCheckWith !== code[i]) {
        continue outer;
      }
    }
    return k;
  }
  return code.length;
}

/** `day4-P-arnau.ts`'s minPeriod. */
function arnau(barcode: string[], log: Log): number {
  const fits = (barcode: string[], size: number): boolean => {
    const refs: string[] = new Array(size).fill("?");
    return barcode.every((s, n) => {
      log.at(-1)![1]++;
      const i = n % size;
      if (s === "?") return true;
      if (refs[i] === "?") {
        refs[i] = s;
        return true;
      }
      if (refs[i] === s) return true;
      return false;
    });
  };
  for (let size = 1; size <= barcode.length; size++) {
    log.push([size, 0, 0]);
    if (fits(barcode, size)) return size;
  }
  return 0;
}

/** `day4-1-joel.java`'s findMinInstructionLength. */
function joel1(barcode: string, log: Log): number {
  const barcodeLength = barcode.length;
  for (let patternLength = 1; patternLength <= barcodeLength; patternLength++) {
    log.push([patternLength, 0, 0]);
    const pattern = new Array<string>(patternLength).fill("\0");
    let possible = true;
    for (let charIndex = 0; charIndex < barcode.length; charIndex++) {
      log.at(-1)![1]++;
      const currentChar = barcode[charIndex]!;
      if (currentChar !== "?") {
        const patternIndex = charIndex % patternLength;
        if (pattern[patternIndex] !== "\0" && pattern[patternIndex] !== currentChar) {
          possible = false;
          break;
        }
        pattern[patternIndex] = currentChar;
      }
    }
    if (possible) return patternLength;
  }
  return barcodeLength;
}

/** `day4-2-joel.java`'s solveUnifiedBarcode, after the reading; `modified` gets each round's `modifiedInThisRound`. */
function joel2(barcode: string, log: Log, modified: number[][] = []): number {
  if (barcode.length === 0) return 0;
  const barcodeLength = barcode.length;
  const knownIndices: number[] = [];
  const knownValues: string[] = [];
  for (let charIndex = 0; charIndex < barcodeLength; charIndex++) {
    if (barcode[charIndex] !== "?") {
      knownIndices.push(charIndex);
      knownValues.push(barcode[charIndex]!);
    }
  }
  const patternTracker = new Array<string>(barcodeLength).fill("\0");
  for (let patternLength = 1; patternLength <= barcodeLength; patternLength++) {
    log.push([patternLength, 0, 0]);
    const modifiedInThisRound: number[] = [];
    let conflictNotFound = true;
    for (let i = 0; i < knownIndices.length; i++) {
      log.at(-1)![1]++;
      const patternIdx = knownIndices[i]! % patternLength;
      const color = knownValues[i]!;
      if (patternTracker[patternIdx] !== "\0" && patternTracker[patternIdx] !== color) {
        conflictNotFound = false;
        break;
      }
      if (patternTracker[patternIdx] === "\0") {
        patternTracker[patternIdx] = color;
        modifiedInThisRound.push(patternIdx);
      }
    }
    modified.push(modifiedInThisRound);
    for (const idx of modifiedInThisRound) patternTracker[idx] = "\0";
    if (conflictNotFound) return patternLength;
  }
  return barcodeLength;
}

/** `day4-P-reference.ts`'s minInstructions. */
function reference(barcode: string, log: Log): number {
  const clashesWithNeighbour = (k: number) => {
    for (let i = 0; i + k < barcode.length; i++) {
      log.at(-1)![2]++;
      const a = barcode[i];
      const b = barcode[i + k];
      if (a !== b && a !== "?" && b !== "?") return true;
    }
    return false;
  };
  const fitsEverySlot = (k: number) => {
    const slots: string[] = new Array(k).fill("?");
    for (let i = 0; i < barcode.length; i++) {
      log.at(-1)![1]++;
      const color = barcode[i]!;
      if (color === "?") continue;
      const slot = i % k;
      if (slots[slot] === "?") slots[slot] = color;
      else if (slots[slot] !== color) return false;
    }
    return true;
  };
  for (let k = 1; k < barcode.length; k++) {
    log.push([k, 0, 0]);
    if (!clashesWithNeighbour(k) && fitsEverySlot(k)) return k;
  }
  return barcode.length;
}

/** Each file's answer and the k it tried, as the instrumented ports above run them. */
function runFile(input: string, part: 1 | 2, variant: string): { total: number; logs: Log[] } {
  const logs: Log[] = [];
  const run = (code: string) => {
    const log: Log = [];
    logs.push(log);
    if (variant === "arnau") return arnau([...code], log);
    if (variant === "joel") return part === 1 ? joel1(code, log) : joel2(code, log);
    if (variant === "reference") return reference(code, log);
    return aleix(code, log);
  };
  if (part === 2) {
    const code = variant === "arnau" ? input.trim().replace(/\r?\n/g, "") : input.split("\n").join("");
    return { total: run(code), logs };
  }
  const codes = variant === "arnau" ? input.trim().split(/\r?\n/) : variant === "joel" ? input.split("\n").filter((l) => l.trim() !== "") : input.split("\n");
  return { total: codes.reduce((sum, code) => sum + run(code), 0), logs };
}

const modelLogs = (model: Day4Model): Log[] => model.runs.map((run) => run.tries.map((t) => [t.k, t.reads, t.screen]));

const VARIANTS = ["", "arnau", "joel", "reference"];

describe("day 4 generator", () => {
  test("is deterministic per seed", () => {
    expect(generate("abc")).toBe(generate("abc"));
    expect(generate("abc")).not.toBe(generate("abd"));
  });

  for (const seed of SEEDS) {
    test(`seed ${seed}: shaped like the real input`, () => {
      const text = generate(seed);
      expect(text.endsWith("\n")).toBe(false);
      const lines = text.split("\n");
      const joined = lines.join("");
      expect(joined.length).toBe(SHAPE.length);
      expect(lines.every((l) => l.length >= SHAPE.line.min && l.length <= SHAPE.line.max)).toBe(true);
      // Every line length shows up, about evenly (the real input has 553 to 597 of each).
      for (let len = SHAPE.line.min; len <= SHAPE.line.max; len++) {
        const share = lines.filter((l) => l.length === len).length / lines.length;
        expect(share).toBeGreaterThan(0.11);
        expect(share).toBeLessThan(0.18);
      }
      expect(/^[roygbv?]+$/.test(joined)).toBe(true);
      const unknown = [...joined].filter((c) => c === "?").length / joined.length;
      expect(Math.abs(unknown - SHAPE.unknown)).toBeLessThan(0.02);
      for (const c of SHAPE.colors) {
        const share = [...joined].filter((x) => x === c).length / (joined.length * (1 - unknown));
        expect(Math.abs(share - 1 / 6)).toBeLessThan(0.03);
      }
    });
  }

  test("the joined barcode needs a period in the pattern's range", () => {
    for (const seed of SEEDS.slice(0, 2)) {
      const answer = solve(generate(seed), 2, "reference").total;
      expect(answer).toBeGreaterThanOrEqual(SHAPE.period.min - 50);
      expect(answer).toBeLessThanOrEqual(SHAPE.period.max);
    }
  });
});

describe("day 4 model replays each file", () => {
  const inputs: [string, string][] = [
    ["sample", sample],
    ["sample-2", sample2],
    ["edge", "?\nr\n??\nrr\nrb\nr?b\nrbr?b"],
  ];

  test("the puzzle's answers on its examples", () => {
    for (const variant of VARIANTS) {
      expect(solve(sample, 1, variant).total).toBe(16);
      expect(solve(sample2, 2, variant).total).toBe(16);
    }
  });

  for (const variant of VARIANTS) {
    for (const part of [1, 2] as const) {
      test(`${variant || "aleix"} part ${part}: the same answer and the same k, passes and screens as its file`, () => {
        for (const [, input] of inputs) {
          const file = runFile(input, part, variant);
          const model = solve(input, part, variant);
          expect(model.total).toBe(file.total);
          expect(modelLogs(model)).toEqual(file.logs);
        }
      });
    }
  }

  test("on generated inputs, every file's model matches it (part 2 checked on the first seed)", () => {
    for (const variant of VARIANTS) {
      for (const seed of SEEDS.slice(0, 3)) {
        const text = generate(seed);
        const file = runFile(text, 1, variant);
        const model = solve(text, 1, variant);
        expect(model.total).toBe(file.total);
        expect(modelLogs(model)).toEqual(file.logs);
      }
      const text = generate(SEEDS[0]!);
      const file = runFile(text, 2, variant);
      const model = solve(text, 2, variant);
      expect(model.total).toBe(file.total);
      expect(modelLogs(model)).toEqual(file.logs);
    }
  });

  test("Aleix's and the reference's loops never try the full length; Arnau's and Joel's do", () => {
    const bc = "rbg"; // only k = 3 fits
    expect(solve(bc, 1).runs[0]!.unchecked).toBe(true);
    expect(solve(bc, 1).runs[0]!.tries.map((t) => t.k)).toEqual([1, 2]);
    expect(solve(bc, 1, "reference").runs[0]!.unchecked).toBe(true);
    expect(solve(bc, 1, "arnau").runs[0]!.tries.map((t) => t.k)).toEqual([1, 2, 3]);
    expect(solve(bc, 1, "joel").runs[0]!.tries.at(-1)!.fits).toBe(true);
  });

  test("Joel's part 2 resets exactly the slots its round filled, in modifiedInThisRound's order", () => {
    for (const text of [sample2, generate(SEEDS[0]!).slice(0, 3000)]) {
      const modified: number[][] = [];
      joel2(text.replace(/\n/g, ""), [], modified);
      const model = solve(text, 2, "joel");
      const run = model.runs[0]!;
      expect(run.tries.map((t) => t.filled)).toEqual(modified.map((m) => m.length));
      run.tries.forEach((t, i) => expect(slotFillOrder(run.code, t.k, t.reads, model.known)).toEqual(modified[i]!));
      // The race's cost: its knownIndices read, then each round's passes and reset.
      const { head, perTry } = costs(model);
      expect(head).toBe(run.code.length);
      expect(perTry[0]).toEqual(run.tries.map((t, i) => t.reads + modified[i]!.length));
    }
  });

  test("the other files' cost is the passes of their loops (the reference's screen included)", () => {
    for (const variant of ["", "arnau", "reference"]) {
      const model = solve(sample, 1, variant);
      const { head, perTry } = costs(model);
      expect(head).toBe(0);
      expect(perTry).toEqual(model.runs.map((run) => run.tries.map((t) => t.screen + t.reads)));
    }
  });

  test("Joel's part 2 reads only the known colours", () => {
    const model = solve(sample2, 2, "joel");
    expect(model.known!.length).toBe([...sample2.replace(/\n/g, "")].filter((c) => c !== "?").length);
    expect(model.runs[0]!.tries.at(-1)!.reads).toBe(model.known!.length);
  });
});
