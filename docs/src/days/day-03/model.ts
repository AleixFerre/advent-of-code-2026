/**
 * Day 3 solution, kept step by step so the visualization can replay it:
 * every `#` of the grid is tried as the corner of a square of every size
 * (part 1, sides along the grid) or of every size and tilt (part 2), and the
 * squares whose other three corners are `#` too are counted.
 * Mirrors `day-3/day3.ts` and `day-3/day3-2.ts`.
 *
 * Part 2's alternative (`day3-2-alt.ts`) walks the same squares with `n` as
 * `size` and `m` as `rotation`, but only tilts one way: `m` goes from 0 up
 * (past `n` if the grid allows) instead of from `-size` to `size - 1`. Every
 * square still has exactly one corner that sees it that way, so the total is
 * the same, but squares are found from other corners. Its bounds also keep
 * every corner on the grid, so it tries exactly the candidates the model keeps.
 *
 * A square is the base point `p` plus two sides: `v = (rotation, size)` and
 * `w = (size, -rotation)`, as (row, col). Its corners are `p`, `p + v`,
 * `p + v + w` and `p + w`; part 1 is `rotation = 0`.
 *
 * The solutions also try sizes and tilts with a corner off the grid; those
 * fail on `undefined` straight away. The model only keeps the candidates whose
 * corners are all on the grid, the only ones worth showing.
 */
import type { Part } from "../../domain/day";

export interface Cell {
  row: number;
  col: number;
}

export interface Grid {
  rows: number;
  cols: number;
  /** 1 where the grid has a `#`, row by row. */
  cells: Uint8Array;
  /** Every `#`, row by row. */
  points: Cell[];
}

/** A `#` the loops try as the base corner, in loop order. */
export interface Base extends Cell {
  /** Candidates (size, rotation) with every corner on the grid. */
  candidates: number;
  /** Index in `squares` of the first square found from here. */
  firstSquare: number;
  /** Squares found from here. */
  squareCount: number;
}

export interface Square {
  /** Index in `bases`. */
  base: number;
  size: number;
  rotation: number;
  /** Index of the candidate that found it, among its base's candidates. */
  candidate: number;
  /** `p`, `p + v`, `p + v + w`, `p + w`: the outline, in order. */
  corners: [Cell, Cell, Cell, Cell];
}

export interface Candidate {
  size: number;
  rotation: number;
}

export interface Day3Model {
  part: Part;
  /** Part 2's alternative, `day3-2-alt.ts`: `rotation` (its `m`) only goes from 0 up. */
  alt: boolean;
  grid: Grid;
  bases: Base[];
  squares: Square[];
  total: number;
}

export function parseGrid(input: string): Grid {
  const lines = input.split("\n").filter((line) => line.trim() !== "");
  const rows = lines.length;
  const cols = Math.max(0, ...lines.map((line) => line.length));
  const cells = new Uint8Array(rows * cols);
  const points: Cell[] = [];
  lines.forEach((line, row) => {
    for (let col = 0; col < line.length; col++) {
      if (line[col] !== "#") continue;
      cells[row * cols + col] = 1;
      points.push({ row, col });
    }
  });
  return { rows, cols, cells, points };
}

export function isPoint(grid: Grid, row: number, col: number): boolean {
  return row >= 0 && row < grid.rows && col >= 0 && col < grid.cols && grid.cells[row * grid.cols + col] === 1;
}

/**
 * Rotations of `size` whose corners are all on the grid, as an inclusive
 * range (`lo > hi` when there are none). Part 1 only has rotation 0; the
 * alternative's `m` goes from 0 to `min(j, x - i - n - 1)`.
 */
export function rotationRange(grid: Grid, base: Cell, size: number, part: Part, alt = false): [number, number] {
  const { row: r, col: c } = base;
  const { rows: h, cols: w } = grid;
  // p + w must be on the grid whatever the rotation: row r + size.
  if (r + size > h - 1) return [1, 0];
  if (part === 1) return c + size <= w - 1 ? [0, 0] : [1, 0];
  // `m <= j && m < x - i - n`, with `n < y - j` from the loop above.
  if (alt) return c + size <= w - 1 ? [0, Math.min(c, h - 1 - r - size)] : [1, 0];
  // Corners: (r + rot, c + size), (r + size, c - rot), (r + size + rot, c + size - rot).
  const lo = Math.max(-size, -r, c - w + 1, c + size - w + 1);
  const hi = Math.min(size - 1, h - 1 - r - size, c, c + size);
  return [lo, hi];
}

/** Largest size worth trying from `base`: any bigger one leaves the grid (`p + w` below, `p + v` to the right). */
export function maxSize(grid: Grid, base: Cell): number {
  return Math.min(grid.rows - 1 - base.row, grid.cols - 1 - base.col);
}

/** Corners of a square, as its outline: `p`, `p + v`, `p + v + w`, `p + w`. */
export function cornersOf(base: Cell, size: number, rotation: number): [Cell, Cell, Cell, Cell] {
  const { row: r, col: c } = base;
  return [
    { row: r, col: c },
    { row: r + rotation, col: c + size },
    { row: r + size + rotation, col: c + size - rotation },
    { row: r + size, col: c - rotation },
  ];
}

/**
 * Which corners `makesSquare` checks, in order, as indices into `cornersOf`.
 * The `&&` stops at the first one that isn't a `#`.
 * Part 1: `(row + size, col)`, `(row, col + size)`, `(row + size, col + size)`.
 * Part 2: `(row + rotation, col + size)`, `(row + size, col - rotation)`, the opposite one.
 */
export const CHECK_ORDER: Record<Part, readonly [number, number, number]> = {
  1: [3, 1, 2],
  2: [1, 3, 2],
};

/** The alternative checks `trees[i + n][j - m]`, `trees[i + m][j + n]`, then the opposite corner. */
export const ALT_CHECK_ORDER: readonly [number, number, number] = [3, 1, 2];

export const checkOrder = (model: Day3Model) => (model.alt ? ALT_CHECK_ORDER : CHECK_ORDER[model.part]);

/** The `index`-th candidate of `base` (sizes ascending, rotations ascending within a size). */
export function candidateAt(model: Day3Model, base: Cell, index: number): Candidate | undefined {
  let left = index;
  for (let size = 1; size <= maxSize(model.grid, base); size++) {
    const [lo, hi] = rotationRange(model.grid, base, size, model.part, model.alt);
    const count = Math.max(0, hi - lo + 1);
    if (left < count) return { size, rotation: lo + left };
    left -= count;
  }
  return undefined;
}

/** `variant` picks an alternative solution of the part: "alt" is `day3-2-alt.ts`. */
export function solve(grid: Grid, part: Part, variant?: string): Day3Model {
  const alt = part === 2 && variant === "alt";
  const bases: Base[] = [];
  const squares: Square[] = [];

  // `i < table.length - 1`, `j < table[i].length - 1`: the last row and column
  // are never the base corner.
  for (const point of grid.points) {
    if (point.row >= grid.rows - 1 || point.col >= grid.cols - 1) continue;
    const base: Base = { ...point, candidates: 0, firstSquare: squares.length, squareCount: 0 };
    const index = bases.push(base) - 1;

    for (let size = 1; size <= maxSize(grid, point); size++) {
      const [lo, hi] = rotationRange(grid, point, size, part, alt);
      for (let rotation = lo; rotation <= hi; rotation++) {
        const corners = cornersOf(point, size, rotation);
        if (corners.every((corner) => isPoint(grid, corner.row, corner.col))) {
          squares.push({ base: index, size, rotation, candidate: base.candidates, corners });
          base.squareCount++;
        }
        base.candidates++;
      }
    }
  }

  return { part, alt, grid, bases, squares, total: squares.length };
}
