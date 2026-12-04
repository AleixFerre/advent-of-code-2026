import { describe, expect, test } from "bun:test";
import { randomInput } from "../../domain/input";
import type { Seed } from "../../domain/random";
import generator, { SHAPE } from "./generator";
import { ALT_CHECK_ORDER, candidateAt, CHECK_ORDER, cornersOf, pairCorners, pairCornersAt, parseGrid, partnerAt, solve } from "./model";
import sample from "./sample.txt?raw";

const generate = (seed: Seed) => randomInput(generator, seed).text;

const SEEDS = ["a", "k3x9q", "zzzzz", "00000", "hello", "q1w2e", "abcde", "9", "seed1", "seed2"];

// --- reference: `day-3/day3-1-aleix.ts` and `day-3/day3-2-aleix.ts`, minus the file reading ---------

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

/** `day-3/day3-2-arnau.ts`, minus the file reading. */
function referenceAlt(file: string): number {
  const trees = file.split("\n").map((a) => a.split(""));
  let res = 0;
  const x = trees.length;
  const y = trees[0]!.length;
  for (let i = 0; i < x - 1; i++) {
    for (let j = 0; j < y - 1; j++) {
      if (trees[i]![j] == "#") {
        for (let n = 1; n < x - i && n < y - j; n++) {
          for (let m = 0; m <= j && m < x - i && m < x - i - n; m++) {
            if (trees[i + n]![j - m] == "#" && trees[i + m]![j + n] == "#" && trees[i + n + m]![j + n - m] == "#") res++;
          }
        }
      }
    }
  }
  return res;
}

/** Every square counted once from a pair of its corners: an independent cross-check of part 2's total. */
function referencePairs(file: string): number {
  const grid = file.split("\n");
  const has = (r: number, c: number) => grid[r]?.[c] === "#";
  const trees: [number, number][] = [];
  const rowStart: number[] = [];
  for (let r = 0; r < grid.length; r++) {
    rowStart.push(trees.length);
    for (let c = 0; c < grid[r]!.length; c++) if (grid[r]![c] === "#") trees.push([r, c]);
  }
  rowStart.push(trees.length);
  let count = 0;
  for (let i = 0; i < trees.length; i++) {
    const [ar, ac] = trees[i]!;
    for (let j = rowStart[ar + 1]!; j < trees.length; j++) {
      const [br, bc] = trees[j]!;
      const dr = br - ar;
      const dc = bc - ac;
      if (dc > 0) continue;
      if (has(br - dc, bc + dr) && has(ar - dc, ac + dr)) count++;
    }
  }
  return count;
}

/** Candidates `day3-2-arnau.ts` tries from `(i, j)`, in its order. */
function altCandidates(rows: number, cols: number, i: number, j: number) {
  const out: { size: number; rotation: number }[] = [];
  for (let n = 1; n < rows - i && n < cols - j; n++) {
    for (let m = 0; m <= j && m < rows - i && m < rows - i - n; m++) out.push({ size: n, rotation: m });
  }
  return out;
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
      // `day3-1-aleix.ts` and `day3-2-aleix.ts` try candidates off the grid too (see below).
      if (!model.bounded) continue;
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

  test("part 2's candidates are day3-2-aleix.ts's loops, corners off the grid included", () => {
    const model = solve(parseGrid(sample), 2);
    expect(model.bounded).toBe(false);
    const { rows, cols } = model.grid;
    let offGrid = 0;
    for (const base of model.bases) {
      // `for (size = 1; size < table[i].length; size++)`, `for (rotation = -size; rotation < size; rotation++)`.
      const expected: { size: number; rotation: number }[] = [];
      for (let size = 1; size < cols; size++) {
        for (let rotation = -size; rotation < size; rotation++) expected.push({ size, rotation });
      }
      expect(base.candidates).toBe(expected.length);
      expected.forEach((c, k) => expect(candidateAt(model, base, k)).toEqual(c));
      expect(candidateAt(model, base, base.candidates)).toBeUndefined();
      for (const { size, rotation } of expected) {
        const off = cornersOf(base, size, rotation).some((c) => c.row < 0 || c.row >= rows || c.col < 0 || c.col >= cols);
        if (off) offGrid++;
      }
    }
    expect(offGrid).toBeGreaterThan(0);
    // The other solutions keep to the grid.
    for (const variant of ["arnau", "joel", "reference"]) expect(solve(parseGrid(sample), 2, variant).bounded).toBe(true);
  });

  test("part 1's candidates are day3-1-aleix.ts's loop, corners off the grid included", () => {
    const model = solve(parseGrid(sample), 1);
    expect(model.bounded).toBe(false);
    const { rows, cols } = model.grid;
    let offGrid = 0;
    for (const base of model.bases) {
      // `for (size = 1; size < table[i].length; size++)`.
      expect(base.candidates).toBe(cols - 1);
      for (let size = 1; size < cols; size++) {
        expect(candidateAt(model, base, size - 1)).toEqual({ size, rotation: 0 });
        if (base.row + size >= rows || base.col + size >= cols) offGrid++;
      }
      expect(candidateAt(model, base, base.candidates)).toBeUndefined();
    }
    expect(offGrid).toBeGreaterThan(0);
    for (const variant of ["arnau", "joel", "reference"]) expect(solve(parseGrid(sample), 1, variant).bounded).toBe(true);
  });

  test("the alternative finds the same squares from other corners", () => {
    const grid = parseGrid(sample);
    const alt = solve(grid, 2, "arnau");
    expect(alt.alt).toBe(true);
    expect(alt.total).toBe(4);
    expect(referenceAlt(sample.trimEnd())).toBe(4);
    // Only part 2 has an alternative.
    expect(solve(grid, 1, "arnau").alt).toBe(false);

    // Tilted the other way: corners (1,0) (0,2) (2,3) (3,1). `day3-2-aleix.ts` sees it
    // from (1, 0) with rotation -1; the alternative, whose `m` is never
    // negative, from (0, 2) with n = 1, m = 2.
    const text = "..#.\n#...\n...#\n.#..";
    const main2 = solve(parseGrid(text), 2);
    expect(main2.total).toBe(1);
    expect(main2.bases[main2.squares[0]!.base]).toMatchObject({ row: 1, col: 0 });
    expect(main2.squares[0]).toMatchObject({ size: 2, rotation: -1 });
    const tilted = solve(parseGrid(text), 2, "arnau");
    expect(tilted.total).toBe(1);
    expect(referenceAlt(text)).toBe(1);
    const square = tilted.squares[0]!;
    expect(tilted.bases[square.base]).toMatchObject({ row: 0, col: 2 });
    expect(square).toMatchObject({ size: 1, rotation: 2 });

    // Same squares as a set: every outline of one is an outline of the other.
    const key = (corners: readonly { row: number; col: number }[]) =>
      corners
        .map((c) => `${c.row},${c.col}`)
        .sort()
        .join(" ");
    const main = solve(grid, 2);
    expect(new Set(alt.squares.map((s) => key(s.corners)))).toEqual(new Set(main.squares.map((s) => key(s.corners))));
  });

  test("the alternative's candidates are its loops'", () => {
    const model = solve(parseGrid(sample), 2, "arnau");
    for (const base of model.bases) {
      const expected = altCandidates(model.grid.rows, model.grid.cols, base.row, base.col);
      expect(base.candidates).toBe(expected.length);
      expected.forEach((c, k) => expect(candidateAt(model, base, k)).toEqual(c));
    }
    for (const square of model.squares) {
      const base = model.bases[square.base]!;
      expect(candidateAt(model, base, square.candidate)).toEqual({ size: square.size, rotation: square.rotation });
    }
    // It checks `trees[i + n][j - m]` first.
    const corners = cornersOf({ row: 0, col: 5 }, 3, 2);
    expect(corners[ALT_CHECK_ORDER[0]]).toEqual({ row: 3, col: 3 });
    expect(corners[ALT_CHECK_ORDER[1]]).toEqual({ row: 2, col: 8 });
    expect(corners[ALT_CHECK_ORDER[2]]).toEqual({ row: 5, col: 6 });
  });

  test("the second alternative (Joel's Java) finds every square 4 times, once from each side", () => {
    const grid = parseGrid(sample);
    const pairs = solve(grid, 2, "joel");
    expect(pairs.pairs).toBe(true);
    expect(pairs.alt).toBe(false);
    expect(pairs.total).toBe(4);
    expect(pairs.squares.length).toBe(16);
    expect(referencePairs(sample.trimEnd())).toBe(4);
    // Only part 2 has it.
    expect(solve(grid, 1, "joel").pairs).toBe(false);

    const order = (c: { row: number; col: number }) => c.row * grid.cols + c.col;
    const key = (corners: readonly { row: number; col: number }[]) => corners.map(order).sort((x, y) => x - y).join(" ");
    for (const square of pairs.squares) {
      expect(pairCornersAt(pairs, square.base, square.candidate)).toEqual(square.corners);
    }
    const counts = new Map<string, number>();
    for (const s of pairs.squares) counts.set(key(s.corners), (counts.get(key(s.corners)) ?? 0) + 1);
    expect([...counts.values()].every((n) => n === 4)).toBe(true);
    expect(new Set(counts.keys())).toEqual(new Set(solve(grid, 2).squares.map((s) => key(s.corners))));
  });

  test("the second alternative's candidates are every other `#`, C and D off the grid included", () => {
    const grid = parseGrid(sample);
    const model = solve(grid, 2, "joel");
    const on = (c: { row: number; col: number }) => c.row >= 0 && c.row < grid.rows && c.col >= 0 && c.col < grid.cols;
    // Some pairs it tries lead off the grid.
    expect(model.bases.some((a, k) => grid.points.some((b, j) => j !== k && !pairCorners(a, b).every(on)))).toBe(true);
    model.bases.forEach((a, k) => {
      const expected = grid.points.map((_, j) => j).filter((j) => j !== k);
      expect(a.candidates).toBe(expected.length);
      expected.forEach((j, index) => expect(partnerAt(model, k, index)).toBe(j));
    });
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
      const part2 = solve(grid, 2).total;
      expect(part2).toBe(reference2(tableOf(text)));
      expect(solve(grid, 2, "arnau").total).toBe(part2);
      expect(referenceAlt(text)).toBe(part2);
      expect(solve(grid, 2, "joel").total).toBe(part2);
      expect(referencePairs(text)).toBe(part2);
    }
  });
});
