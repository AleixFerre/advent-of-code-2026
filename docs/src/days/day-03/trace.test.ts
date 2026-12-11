import { describe, expect, test } from "bun:test";
import { checkOrder, parseGrid, solve } from "./model";
import sample from "./sample.txt?raw";
import { INLINE_CODE, MAIN_CODE, PAIRS_CODE } from "./visualization";

/** Solution files by `part:variant`, as the solution repository names them. */
const FILES: Record<string, string> = {
  "1:arnau": "day3-1-arnau.ts",
  "1:joel": "day3-1-joel.java",
  "2:arnau": "day3-2-arnau.ts",
};

describe("day 3 part 1 alternatives", () => {
  const grid = parseGrid(sample);
  const main = solve(grid, 1);
  const key = (m: typeof main) => m.squares.map((s) => `${s.corners[0].row},${s.corners[0].col},${s.size}`);

  test("find the same squares, in the same order", () => {
    for (const variant of ["arnau", "joel"]) {
      const model = solve(grid, 1, variant);
      expect(model.variant).toBe(variant);
      expect(key(model)).toEqual(key(main));
    }
  });

  test("Joel's also visits the # on the last row and column, with nothing to try", () => {
    const joel = solve(grid, 1, "joel");
    const edge = joel.bases.filter((b) => b.row === grid.rows - 1 || b.col === grid.cols - 1);
    expect(joel.bases.length).toBe(main.bases.length + edge.length);
    expect(edge.every((b) => b.candidates === 0)).toBe(true);
  });

  test("Joel's checks the right corner first, Arnau's the one below", () => {
    expect(checkOrder(solve(grid, 1, "joel"))).toEqual([1, 3, 2]);
    expect(checkOrder(solve(grid, 1, "arnau"))).toEqual(checkOrder(main));
  });
});

describe("day 3 code trace", () => {
  for (const [part, file] of [[1, "day3-1-aleix.ts"], [2, "day3-2-aleix.ts"]] as const) {
    test(`every traced line is in ${file}`, async () => {
      const lines = (await Bun.file(new URL(`../../../../day-3/${file}`, import.meta.url)).text()).split("\n");
      for (const text of Object.values(MAIN_CODE[part])) {
        expect({ text, count: lines.filter((line) => line.includes(text)).length }).toEqual({ text, count: 1 });
      }
    });
  }

  for (const [key, code] of Object.entries(INLINE_CODE)) {
    test(`every traced line is in ${FILES[key]}`, async () => {
      const lines = (await Bun.file(new URL(`../../../../day-3/${FILES[key]}`, import.meta.url)).text()).split("\n");
      for (const text of [code.start, code.point, code.found, code.end, ...code.checks]) {
        expect(lines.filter((line) => line.includes(text)).length).toBe(1);
      }
    });
  }
});

describe("day 3 part 2, Joel's pairs", () => {
  const grid = parseGrid(sample);

  test("finds every square 4 times and answers count / 4, like the main solution", () => {
    const joel = solve(grid, 2, "joel");
    expect(joel.pairs).toBe(true);
    expect(joel.squares.length).toBe(4 * joel.total);
    expect(joel.total).toBe(solve(grid, 2).total);
  });

  test("every traced line is in day3-2-joel.java", async () => {
    const lines = (await Bun.file(new URL("../../../../day-3/day3-2-joel.java", import.meta.url)).text()).split("\n");
    for (const text of ["int count = 0", "Point A = trees.get(i)", "if (treeSet.contains(C) && treeSet.contains(D))", "count++", "return count / 4"]) {
      expect(lines.filter((line) => line.includes(text)).length).toBe(1);
    }
  });
});

describe("day 3, the reference's pairs", () => {
  const grid = parseGrid(sample);

  test("find every square once, with the main solution's totals", () => {
    for (const part of [1, 2] as const) {
      const reference = solve(grid, part, "reference");
      expect(reference.pairs).toBe(true);
      expect(reference.perSquare).toBe(1);
      expect(reference.total).toBe(solve(grid, part).total);
    }
  });

  for (const [key, code] of Object.entries(PAIRS_CODE)) {
    const file = { "2:joel": "day3-2-joel.java", "1:reference": "day3-1-reference.ts", "2:reference": "day3-2-reference.ts" }[key]!;
    test(`every traced line is in ${file}`, async () => {
      const lines = (await Bun.file(new URL(`../../../../day-3/${file}`, import.meta.url)).text()).split("\n");
      for (const text of Object.values(code)) {
        expect(lines.filter((line) => line.includes(text)).length).toBe(1);
      }
    });
  }
});
