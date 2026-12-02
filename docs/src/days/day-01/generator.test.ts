import { describe, expect, test } from "bun:test";
import { randomInput } from "../../domain/input";
import type { Seed } from "../../domain/random";
import generator, { SHAPE } from "./generator";
import { parseNumbers, solve } from "./model";

const generate = (seed: Seed) => randomInput(generator, seed).text;

const SEEDS = ["a", "k3x9q", "zzzzz", "00000", "hello", "q1w2e", "abcde", "9", "seed1", "seed2"];

function countsOf(numbers: number[]): number[] {
  const counts = new Map<number, number>();
  for (const n of numbers) counts.set(n, (counts.get(n) ?? 0) + 1);
  return [...counts.values()].sort((a, b) => b - a);
}

describe("day 1 generator", () => {
  test("the same seed gives the same input, another seed another one", () => {
    expect(generate("k3x9q")).toBe(generate("k3x9q"));
    expect(generate("k3x9q")).not.toBe(generate("k3x9r"));
  });

  for (const seed of SEEDS) {
    test(`seed "${seed}" has the real input's shape`, () => {
      const numbers = parseNumbers(generate(seed));
      expect(numbers.length).toBe(SHAPE.total);
      expect(Math.min(...numbers)).toBeGreaterThanOrEqual(SHAPE.min);
      expect(Math.max(...numbers)).toBeLessThanOrEqual(SHAPE.max);

      const counts = countsOf(numbers);
      expect(counts.length).toBe(SHAPE.distinct);
      expect(counts.slice(0, SHAPE.top.length)).toEqual([...SHAPE.top]);
      expect(counts.slice(-SHAPE.bottom.length).reverse()).toEqual([...SHAPE.bottom]);
      const bulk = counts.slice(SHAPE.top.length, -SHAPE.bottom.length);
      expect(bulk.every((c) => c >= SHAPE.bulk.min && c <= SHAPE.bulk.max)).toBe(true);
    });

    test(`seed "${seed}" picks well-defined buckets in both parts`, () => {
      const numbers = parseNumbers(generate(seed));
      for (const part of [1, 2] as const) {
        const model = solve(numbers, part);
        const count = (rank: number) => model.buckets[model.sorted[rank]!]!.count;
        expect(model.picked.map((b) => model.buckets[b]!.count)).toEqual(
          part === 1 ? [...SHAPE.top] : [...SHAPE.bottom],
        );
        // The fourth bucket never ties with the third, so the product doesn't depend on order.
        expect(count(3)).not.toBe(count(2));
      }
    });
  }
});
