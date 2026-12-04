/**
 * Day 3 solution, kept step by step so the visualization can replay it:
 * every `#` of the grid is tried as the corner of a square of every size
 * (part 1, sides along the grid) or of every size and tilt (part 2), and the
 * squares whose other three corners are `#` too are counted.
 * Mirrors `day-3/day3-1-aleix.ts` and `day-3/day3-2-aleix.ts`.
 *
 * Part 1's alternatives sweep the same way: Arnau's (`day3-1-arnau.ts`) with other
 * names (`n` for `size`, `res` for `total`), Joel's (`day3-1-joel.ts`) checking
 * the right corner before the one below, and trying every `#` as the corner,
 * those on the last row or column too (they just have no size to try).
 *
 * Part 2's alternative (`day3-2-arnau.ts`) walks the same squares with `n` as
 * `size` and `m` as `rotation`, but only tilts one way: `m` goes from 0 up
 * (past `n` if the grid allows) instead of from `-size` to `size - 1`. Every
 * square still has exactly one corner that sees it that way, so the total is
 * the same, but squares are found from other corners. Its bounds also keep
 * every corner on the grid, so it tries exactly the candidates the model keeps.
 *
 * Part 2's second alternative (Joel's `day3-2-joel.java`) has no sizes or
 * tilts: it takes every `#` as `A` and every other `#` as `B`, as one side of
 * a square. Turning `AB` by 90° gives the other two corners, `C = B + (-dc, dr)`
 * and `D = A + (-dc, dr)`, looked up in a set of the trees. Each square is
 * found four times, once from each side, so the answer is `count / 4`. Its
 * bases are every `#` and its candidates every other `#`, those whose `C` or
 * `D` fall off the grid too: they are looked up all the same, and aren't in
 * the set.
 *
 * The reference solutions (`day3-1-reference.ts`, `day3-2-reference.ts`) work by
 * pairs too, but only take as `B` the corner next to `A` that sees each square
 * once: `A` is the square's top corner (the left one of two level ones) and `B`
 * its neighbour lower down and not to the right. In part 1 that is the tree
 * straight below `A`, in its column (the loops go column by column, and stop
 * once `D` would fall off the right edge); in part 2 any later tree in reading order
 * with `dr > 0` and `dc <= 0`, until `D` would fall off the right edge (then
 * no later `B` can bring it back, so the loop stops). No dividing by 4.
 * Every `B` they try is replayed, `C` off the grid included: `isTree` reads
 * `undefined` there.
 *
 * A square is the base point `p` plus two sides: `v = (rotation, size)` and
 * `w = (size, -rotation)`, as (row, col). Its corners are `p`, `p + v`,
 * `p + v + w` and `p + w`; part 1 is `rotation = 0`.
 *
 * `day3-1-aleix.ts` and `day3-2-aleix.ts` have no bounds on their loops: from
 * every base they try every `size` up to the row's width (and in part 2 every
 * `rotation` from `-size` to `size - 1`), wherever the corners land. Those
 * off the grid fail on `undefined`, at the first one the `&&` checks. The
 * model replays them all (`bounded: false`). The other solutions keep their
 * corners on the grid, and so do their candidates.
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
  /**
   * `p`, `p + v`, `p + v + w`, `p + w`: the outline, in order. With `pairs`,
   * `A`, `B`, `C`, `D` (`size` and `rotation` are then `AB`'s `dc` and `dr`).
   */
  corners: [Cell, Cell, Cell, Cell];
}

export interface Candidate {
  size: number;
  rotation: number;
}

export interface Day3Model {
  part: Part;
  /** The solution file replayed: "" for the main one, otherwise its variant ("arnau", "joel"). */
  variant: string;
  /** Part 2's alternative, `day3-2-arnau.ts`: `rotation` (its `m`) only goes from 0 up. */
  alt: boolean;
  /**
   * Only candidates with every corner on the grid. False for `day3-1-aleix.ts`
   * and `day3-2-aleix.ts`, whose loops try every `size` from 1 to `cols - 1`
   * (and in part 2 every `rotation` from `-size` to `size - 1`), corners off
   * the grid included.
   */
  bounded: boolean;
  /** Pairs of `#` (A, B) as a side: Joel's `day3-2-joel.java` and the reference solutions. */
  pairs: boolean;
  /** Times each square is found: 4 for Joel's pairs (once per side), else 1. */
  perSquare: number;
  grid: Grid;
  bases: Base[];
  squares: Square[];
  /**
   * With `pairs`, every base's candidates: the `B`, as indices into
   * `grid.points`, of base `k` are `partners[partnerStart[k]]` up to
   * `partners[partnerStart[k + 1]]` (not included).
   */
  partners?: Int32Array;
  partnerStart?: Int32Array;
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

/** Largest size the model's loops try from `base`. */
export function sizeLimit(model: Day3Model, base: Cell): number {
  return model.bounded ? maxSize(model.grid, base) : model.grid.cols - 1;
}

/** Rotations the model's loops try for `size`, as an inclusive range (`lo > hi` when there are none). */
export function tiltRange(model: Day3Model, base: Cell, size: number): [number, number] {
  if (model.bounded) return rotationRange(model.grid, base, size, model.part, model.alt);
  return model.part === 1 ? [0, 0] : [-size, size - 1];
}

/**
 * Unbounded, the index of candidate `(size, rotation)` among all the loops
 * try: part 1 has one per size, part 2 `2 * s` for every size `s` before.
 */
const unboundedIndex = (part: Part, size: number, rotation: number) =>
  part === 1 ? size - 1 : size * (size - 1) + rotation + size;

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

/** Part 1's second alternative checks `grid[r][c + k]`, `grid[r + k][c]`, then the opposite corner. */
export const ALT2_CHECK_ORDER: readonly [number, number, number] = [1, 3, 2];

/** The second alternative knows `B` is a `#`: it checks `C`, then `D`. */
export const PAIRS_CHECK_ORDER: readonly [number, number] = [2, 3];

export const checkOrder = (model: Day3Model): readonly number[] =>
  model.pairs
    ? PAIRS_CHECK_ORDER
    : model.alt
      ? ALT_CHECK_ORDER
      : model.part === 1 && model.variant === "joel"
        ? ALT2_CHECK_ORDER
        : CHECK_ORDER[model.part];

/** `A`, `B` and the two corners `AB` turned by 90° leads to: `C = B + (-dc, dr)`, `D = A + (-dc, dr)`. */
export function pairCorners(a: Cell, b: Cell): [Cell, Cell, Cell, Cell] {
  const dr = b.row - a.row;
  const dc = b.col - a.col;
  return [
    { row: a.row, col: a.col },
    { row: b.row, col: b.col },
    { row: b.row - dc, col: b.col + dr },
    { row: a.row - dc, col: a.col + dr },
  ];
}

/** With `pairs`: the `index`-th `B` of base `k`, as an index into `grid.points`. */
export function partnerAt(model: Day3Model, k: number, index: number): number | undefined {
  const { partners, partnerStart } = model;
  if (!partners || !partnerStart || index < 0) return undefined;
  const at = partnerStart[k]! + index;
  return at < partnerStart[k + 1]! ? partners[at] : undefined;
}

/** With `pairs`: the corners of base `k`'s `index`-th candidate. */
export function pairCornersAt(model: Day3Model, k: number, index: number): [Cell, Cell, Cell, Cell] | undefined {
  const b = partnerAt(model, k, index);
  return b === undefined ? undefined : pairCorners(model.bases[k]!, model.grid.points[b]!);
}

/** The `index`-th candidate of `base` (sizes ascending, rotations ascending within a size). */
export function candidateAt(model: Day3Model, base: Cell, index: number): Candidate | undefined {
  let left = index;
  for (let size = 1; size <= sizeLimit(model, base); size++) {
    const [lo, hi] = tiltRange(model, base, size);
    const count = Math.max(0, hi - lo + 1);
    if (left < count) return { size, rotation: lo + left };
    left -= count;
  }
  return undefined;
}

/**
 * Which `B` a pairs solution tries for `A` (both indices into `grid.points`,
 * in reading order); "stop" ends `A`'s loop.
 *
 * - Joel's `day3-2-joel.java`: every other `#`. Every square is found 4 times.
 * - The reference's part 1: the `#` below `A` in its column.
 * - The reference's part 2: the later `#` lower down and not to the right, until `D` is off the grid.
 */
type PairRule = (a: Cell, b: Cell, i: number, j: number, grid: Grid) => boolean | "stop";

const PAIR_RULES = {
  "2:joel": (_a, _b, i, j) => i !== j,
  "1:reference": (a, b, _i, _j, grid) => {
    if (b.col !== a.col || b.row <= a.row) return false;
    // `if (a.col + side >= forest.cols) break;`
    return a.col + (b.row - a.row) >= grid.cols ? "stop" : true;
  },
  "2:reference": (a, b, i, j, grid) => {
    if (j <= i) return false;
    const dr = b.row - a.row;
    if (a.col + dr >= grid.cols) return "stop";
    return dr > 0 && b.col <= a.col;
  },
} satisfies Record<string, PairRule>;

const pairRuleOf = (part: Part, variant: string): PairRule | undefined =>
  (PAIR_RULES as Record<string, PairRule>)[`${part}:${variant}`];

/**
 * The points' indices column by column, in the order `Map.groupBy` gives:
 * columns as their first `#` comes in reading order, each top to bottom.
 */
function byColumn(points: Cell[]): number[] {
  const columns = new Map<number, number[]>();
  points.forEach((point, i) => {
    const column = columns.get(point.col);
    if (column) column.push(i);
    else columns.set(point.col, [i]);
  });
  return [...columns.values()].flat();
}

/**
 * A pairs solution: every `(A, B)` its rule tries, wherever `C` and `D` land.
 * Every `#` is an `A`, in reading order, or column by column for the
 * reference's part 1.
 */
function solvePairs(grid: Grid, part: Part, variant: string, rule: PairRule): Day3Model {
  const { points } = grid;
  const bases: Base[] = [];
  const squares: Square[] = [];
  const partnerStart = new Int32Array(points.length + 1);
  const partners: number[] = [];
  const order = part === 1 && variant === "reference" ? byColumn(points) : points.map((_, i) => i);

  order.forEach((i, k) => {
    const a = points[i]!;
    const base: Base = { ...a, candidates: 0, firstSquare: squares.length, squareCount: 0 };
    bases.push(base);
    partnerStart[k] = partners.length;
    for (let j = 0; j < points.length; j++) {
      const b = points[j]!;
      const tried = rule(a, b, i, j, grid);
      if (tried === "stop") break;
      if (!tried) continue;
      const corners = pairCorners(a, b);
      const [, , c, d] = corners;
      if (isPoint(grid, c.row, c.col) && isPoint(grid, d.row, d.col)) {
        squares.push({ base: k, size: b.col - a.col, rotation: b.row - a.row, candidate: base.candidates, corners });
        base.squareCount++;
      }
      partners.push(j);
      base.candidates++;
    }
  });
  partnerStart[points.length] = partners.length;

  // Joel's `return count / 4;`
  const perSquare = variant === "joel" ? 4 : 1;
  return {
    part,
    variant,
    alt: false,
    bounded: true,
    pairs: true,
    perSquare,
    grid,
    bases,
    squares,
    partners: Int32Array.from(partners),
    partnerStart,
    total: squares.length / perSquare,
  };
}

/**
 * `variant` picks an alternative solution of the part: "arnau" is `day3-1-arnau.ts`
 * or `day3-2-arnau.ts`, "joel" `day3-1-joel.ts` or `day3-2-joel.ts`, "reference"
 * `day3-1-reference.ts` or `day3-2-reference.ts`.
 */
export function solve(grid: Grid, part: Part, variant = ""): Day3Model {
  const rule = pairRuleOf(part, variant);
  if (rule) return solvePairs(grid, part, variant, rule);
  const alt = part === 2 && variant === "arnau";
  // `day3-1-aleix.ts` and `day3-2-aleix.ts` try every size (and tilt), on the grid or not.
  const bounded = variant !== "";
  // Joel's part 1 loops over every cell, last row and column included.
  const everyPoint = part === 1 && variant === "joel";
  const bases: Base[] = [];
  const squares: Square[] = [];

  // `i < table.length - 1`, `j < table[i].length - 1`: the last row and column
  // are never the base corner (Joel's part 1 does try them: no size fits).
  for (const point of grid.points) {
    if (!everyPoint && (point.row >= grid.rows - 1 || point.col >= grid.cols - 1)) continue;
    const base: Base = { ...point, candidates: 0, firstSquare: squares.length, squareCount: 0 };
    const index = bases.push(base) - 1;

    // Squares can only be on the grid: only those candidates are looked at.
    // Unbounded, they are numbered among all the loops try.
    for (let size = 1; size <= maxSize(grid, point); size++) {
      const [lo, hi] = rotationRange(grid, point, size, part, alt);
      for (let rotation = lo; rotation <= hi; rotation++) {
        const candidate = bounded ? base.candidates : unboundedIndex(part, size, rotation);
        const corners = cornersOf(point, size, rotation);
        if (corners.every((corner) => isPoint(grid, corner.row, corner.col))) {
          squares.push({ base: index, size, rotation, candidate, corners });
          base.squareCount++;
        }
        base.candidates++;
      }
    }
    // `size < table[i].length` (and `rotation` from `-size` to `size - 1`): the next one is past the last.
    if (!bounded) base.candidates = unboundedIndex(part, grid.cols, -grid.cols);
  }

  return { part, variant, alt, bounded, pairs: false, perSquare: 1, grid, bases, squares, total: squares.length };
}
