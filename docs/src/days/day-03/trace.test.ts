import { describe, expect, test } from "bun:test";
import { checkOrder, parseGrid, solve } from "./model";
import sample from "./sample.txt?raw";
import { INLINE_CODE } from "./visualization";

/** Solution files by `part:variant`, as the solution repository names them. */
const FILES: Record<string, string> = {
  "1:alt": "day3-alt.ts",
  "1:alt2": "day3-alt2.ts",
  "2:alt": "day3-2-alt.ts",
};

describe("day 3 part 1 alternatives", () => {
  const grid = parseGrid(sample);
  const main = solve(grid, 1);
  const key = (m: typeof main) => m.squares.map((s) => `${s.corners[0].row},${s.corners[0].col},${s.size}`);

  test("find the same squares, in the same order", () => {
    for (const variant of ["alt", "alt2"]) {
      const model = solve(grid, 1, variant);
      expect(model.variant).toBe(variant);
      expect(key(model)).toEqual(key(main));
    }
  });

  test("Joel's also visits the # on the last row and column, with nothing to try", () => {
    const joel = solve(grid, 1, "alt2");
    const edge = joel.bases.filter((b) => b.row === grid.rows - 1 || b.col === grid.cols - 1);
    expect(joel.bases.length).toBe(main.bases.length + edge.length);
    expect(edge.every((b) => b.candidates === 0)).toBe(true);
  });

  test("Joel's checks the right corner first, Arnau's the one below", () => {
    expect(checkOrder(solve(grid, 1, "alt2"))).toEqual([1, 3, 2]);
    expect(checkOrder(solve(grid, 1, "alt"))).toEqual(checkOrder(main));
  });
});

describe("day 3 code trace", () => {
  for (const [key, code] of Object.entries(INLINE_CODE)) {
    test(`every traced line is in ${FILES[key]}`, async () => {
      const lines = (await Bun.file(new URL(`../../../../day-3/${FILES[key]}`, import.meta.url)).text()).split("\n");
      for (const text of [code.start, code.point, code.found, code.end, ...code.checks]) {
        expect(lines.filter((line) => line.includes(text)).length).toBe(1);
      }
    });
  }
});
