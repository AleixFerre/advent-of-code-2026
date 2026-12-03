import { describe, expect, test } from "bun:test";
import { randomInput } from "../../domain/input";
import type { Seed } from "../../domain/random";
import generator, { SHAPE } from "./generator";
import { AMOUNT, COLORS, parseMoves, solve } from "./model";

const generate = (seed: Seed) => randomInput(generator, seed).text;

const SEEDS = ["a", "k3x9q", "zzzzz", "00000", "hello", "q1w2e", "abcde", "9", "seed1", "seed2"];

// --- reference: `day-2/day2-1-aleix.ts` and `day-2/day2-2-aleix.ts`, minus the file reading ---------

function reference1(moves: number[]): number {
  let current = 0;
  let sum = 0;
  for (const move of moves) {
    sum += ((move - current + AMOUNT - 1) % AMOUNT) + 1;
    current = move;
  }
  return sum;
}

function reference2(moves: number[]): { sum: number; indexAmount: [number, number][] } {
  const frequencies = new Map<number, number>();
  for (const num of moves) frequencies.set(num, (frequencies.get(num) ?? 0) + 1);

  const findNextOptimum = (currentPos: number) => {
    for (let distance = 5; distance > 0; distance--) {
      const possible = (currentPos + distance) % AMOUNT;
      if (frequencies.has(possible)) return possible;
    }
    return -1;
  };

  const indexAmount: [number, number][] = [];
  let currentPos = 0;
  while (currentPos !== -1) {
    const here = frequencies.get(currentPos);
    if (!here) break;
    indexAmount.push([currentPos, here]);
    const nextPos = findNextOptimum(currentPos);
    frequencies.delete(currentPos);
    currentPos = nextPos;
  }

  let sum = 0;
  for (let i = 0; i < indexAmount.length; i++) {
    const [index, amount] = indexAmount[i]!;
    const next = indexAmount[i + 1];
    sum += amount * AMOUNT;
    if (next) sum += ((next[0] - index + AMOUNT) % AMOUNT) - AMOUNT;
  }
  return { sum, indexAmount };
}

/** `day-2/day2-2-arnau.ts`. */
function referenceAlt(moves: number[]): number {
  const count = new Array<number>(AMOUNT).fill(0);
  for (const move of moves) count[move]!++;
  let edgecase = 0;
  for (let i = 1; i < AMOUNT; i++) {
    if (count[i] === 0) edgecase = i;
    else break;
  }
  return (moves.length - 1) * AMOUNT + 1 + edgecase;
}

/** The previous part 2: walks the sorted moves one by one; must agree with the shortcut. */
function walkSorted(indexAmount: [number, number][]): number {
  return reference1(indexAmount.flatMap(([color, amount]) => new Array<number>(amount).fill(color)));
}

describe("day 2 model", () => {
  test("parses colour letters and ignores anything else", () => {
    expect(parseMoves("royg\nbv x\n")).toEqual([0, 1, 2, 3, 4, 5]);
  });

  test("the same colour again is a full turn", () => {
    expect(solve([0, 0, 3], 1).walk!.distance).toEqual([6, 6, 3]);
  });

  test("part 2 sums every colour as full turns, minus what each jump saves", () => {
    // r×5 → v (5) → v×3 → b (5) → b×4 → y (4) → y×2 → o (5) → o×2
    const model = solve(parseMoves("rvobyrrbvoyrbbvr"), 2);
    expect(model.groups!.map((g) => g.correction)).toEqual([-1, -1, -2, -1, 0]);
    expect(model.total).toBe(91);
  });

  test("part 2 orders red first, then always the farthest colour left", () => {
    // No green: from blue, distance 5 (green) misses and distance 4 (yellow) hits.
    const model = solve(parseMoves("rvobyrrbvoyrbbvr"), 2);
    expect(model.order!.map((s) => COLORS[s.pos]).join("")).toBe("rvbyo");
    expect(model.order![2]!.probes.map((p) => p.found)).toEqual([false, true]);
    expect(model.order!.at(-1)!.next).toBe(-1);
  });

  test("matches the solutions on random inputs", () => {
    for (const seed of SEEDS) {
      const moves = parseMoves(generate(seed));
      const { sum, indexAmount } = reference2(moves);
      expect(solve(moves, 1).total).toBe(reference1(moves));
      expect(solve(moves, 2).total).toBe(sum);
      expect(sum).toBe(walkSorted(indexAmount));
      expect(solve(moves, 2, "arnau").total).toBe(referenceAlt(moves));
    }
  });

  test("the alternative agrees with part 2 whenever red is there, missing colours included", () => {
    for (const input of ["r", "rrr", "rv", "rb", "ry", "rgv", "rvobyrrbvoyrbbvr", "rrbbvv", "rgg"]) {
      const moves = parseMoves(input);
      const model = solve(moves, 2, "arnau");
      expect(model.total).toBe(solve(moves, 2).total);
      expect(model.total).toBe(referenceAlt(moves));
    }
    // The bundled sample without o or y: edgecase 2, the needle ends on g.
    const edge = parseMoves("rgvbrrbgvvbgr");
    expect(solve(edge, 2, "arnau").alt!.edgecase).toBe(2);
    expect(solve(edge, 2, "arnau").total).toBe(75);
    expect(solve(edge, 2).total).toBe(75);
    // No o or y: the loop marks both and stops at g.
    expect(solve(parseMoves("rgv"), 2, "arnau").alt!.probes.map((p) => p.empty)).toEqual([true, true, false]);
  });
});

describe("day 2 generator", () => {
  test("the same seed gives the same input, another seed another one", () => {
    expect(generate("k3x9q")).toBe(generate("k3x9q"));
    expect(generate("k3x9q")).not.toBe(generate("k3x9r"));
  });

  for (const seed of SEEDS) {
    test(`seed "${seed}" is one line of moves with every colour`, () => {
      const text = generate(seed);
      expect(text.trim()).toMatch(/^[royvgb]+$/);
      const moves = parseMoves(text);
      expect(moves.length).toBe(SHAPE.total);
      expect(new Set(moves).size).toBe(AMOUNT);
      // Part 2 groups every move.
      expect(solve(moves, 2).groups!.reduce((n, g) => n + g.amount, 0)).toBe(SHAPE.total);
    });
  }
});
