import { describe, expect, test } from "bun:test";
import { randomInput } from "../../domain/input";
import type { Seed } from "../../domain/random";
import generator, { SHAPE } from "./generator";
import { candidateAt, CHECK_ORDER, cornersOf, parseGrid, solve } from "./model";
import sample from "./sample.txt?raw";

const generate = (seed: Seed) => randomInput(generator, seed).text;

const SEEDS = ["a", "k3x9q", "zzzzz", "00000", "hello", "q1w2e", "abcde", "9", "seed1", "seed2"];

// --- reference: `day-3/day3.ts` and `day-3/day3-2.ts`, minus the file reading ---------

const isPoint = (table: string[], row: number, col: number) => table[row]?.[col] === "#";

function reference1(table: string[]): number {
  let total = 0;
  for (let i = 0; i < table.length - 1; i++) {
    for (let j = 0; j < table[i]!.length - 1; j++) {
      if (!isPoint(table, i, j)) continue;
      for (let size = 1; size < table[i]!.length; size++) {
        if (isPoint(table, i + size, j) && isPoint(table, i, j + size) && isPoint(table, i + size, j + size)) total++;
      }
    }
  }
  return total;
}

function reference2(table: string[]): number {
  let total = 0;
  for (let i = 0; i < table.length - 1; i++) {
    for (let j = 0; j < table[i]!.length - 1; j++) {
      if (!isPoint(table, i, j)) continue;
      for (let size = 1; size < table[i]!.length; size++) {
        for (let rotation = -size; rotation < size; rotation++) {
          if (
            isPoint(table, i + rotation, j + size) &&
            isPoint(table, i + size, j - rotation) &&
            isPoint(table, i + size + rotation, j + size - rotation)
          ) {
            total++;
          }
        }
      }
    }
  }
  return total;
}

const tableOf = (text: string) => text.split("\n");

describe("day 3 model", () => {
  test("the sample has 2 straight squares and 4 in all", () => {
    const grid = parseGrid(sample);
    expect(solve(grid, 1).total).toBe(2);
    expect(solve(grid, 2).total).toBe(4);
    expect(reference1(tableOf(sample.trimEnd()))).toBe(2);
    expect(reference2(tableOf(sample.trimEnd()))).toBe(4);
  });

  test("a tilted square is found once, from its own base", () => {
    // p = (0, 1), v = (1, 2), w = (2, -1): corners (0,1) (1,3) (3,2) (2,0).
    const text = ".#..\n...#\n#...\n..#.";
    const model = solve(parseGrid(text), 2);
    expect(model.total).toBe(1);
    expect(model.squares[0]).toMatchObject({ size: 2, rotation: 1 });
    expect(solve(parseGrid(text), 1).total).toBe(0);
  });

  test("candidates map back to the square that found them", () => {
    for (const part of [1, 2] as const) {
      const model = solve(parseGrid(sample), part);
      for (const square of model.squares) {
        const base = model.bases[square.base]!;
        expect(candidateAt(model, base, square.candidate)).toEqual({ size: square.size, rotation: square.rotation });
        expect(cornersOf(base, square.size, square.rotation)).toEqual(square.corners);
      }
      // Every candidate of every base is on the grid.
      for (const base of model.bases) {
        for (let k = 0; k < base.candidates; k++) {
          const { size, rotation } = candidateAt(model, base, k)!;
          for (const corner of cornersOf(base, size, rotation)) {
            expect(corner.row).toBeGreaterThanOrEqual(0);
            expect(corner.col).toBeGreaterThanOrEqual(0);
            expect(corner.row).toBeLessThan(model.grid.rows);
            expect(corner.col).toBeLessThan(model.grid.cols);
          }
        }
        expect(candidateAt(model, base, base.candidates)).toBeUndefined();
      }
    }
  });

  test("the checks follow `makesSquare`", () => {
    // Part 1 checks (row + size, col) first, part 2 (row + rotation, col + size).
    const corners = cornersOf({ row: 0, col: 0 }, 3, 0);
    expect(corners[CHECK_ORDER[1][0]]).toEqual({ row: 3, col: 0 });
    expect(corners[CHECK_ORDER[2][0]]).toEqual({ row: 0, col: 3 });
  });
});

describe("day 3 generator", () => {
  test("the same seed gives the same input, another seed another one", () => {
    expect(generate("k3x9q")).toBe(generate("k3x9q"));
    expect(generate("k3x9q")).not.toBe(generate("k3x9r"));
  });

  for (const seed of SEEDS) {
    test(`seed "${seed}" has the real input's shape`, () => {
      const text = generate(seed);
      expect(text).toMatch(/^[.#\n]+$/);
      expect(text.endsWith("\n")).toBe(false);
      const lines = text.split("\n");
      expect(lines.length).toBe(SHAPE.rows);
      expect(lines.every((line) => line.length === SHAPE.cols)).toBe(true);
      expect(parseGrid(text).points.length).toBe(SHAPE.points);
    });
  }

  test("matches the solutions on random inputs", () => {
    // The brute force of part 2 is slow: a few seeds are enough.
    for (const seed of SEEDS.slice(0, 3)) {
      const text = generate(seed);
      const grid = parseGrid(text);
      const part1 = solve(grid, 1).total;
      expect(part1).toBe(reference1(tableOf(text)));
      expect(part1).toBeGreaterThan(0);
      expect(solve(grid, 2).total).toBe(reference2(tableOf(text)));
    }
  });
});
