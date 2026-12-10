/**
 * Day 10, solved step by step the way each solution file does it, so the
 * visualization can replay any instant. Pure: no DOM.
 *
 * Every region is a row of mazes; each maze holds one robot (`@`, top left)
 * and one shelter (`S`, bottom right). Cells are kept as indices: Arnau's
 * files work on each maze cut out of the region (`r * w + c` in the maze, `w`
 * its width), the reference's on the whole region (`row * width + column`).
 *
 * Part 1:
 * - `day10-1-arnau.ts` (`arnau1`): `splitColumns` cuts each region at the
 *   columns that are `#` from top to bottom (checked only where row 1 has a
 *   `#`), each maze keeping both wall columns, and maps it to numbers
 *   (`#` -1, `@` -2, `S` 0, `.` -3). `solveMaze` then grows a breadth-first
 *   search from the bottom-right cell (the shelter): each `step++` takes every
 *   candidate in turn (`shift`), checks its neighbours up, right, down, left,
 *   and writes `step` into every one that isn't a wall and isn't numbered yet
 *   (`neighbourValue > step || neighbourValue < -1`). It stops after the first
 *   level that numbers `[1,1]` (the robot), and returns `step`. The region adds
 *   its mazes' steps; the answer multiplies the regions' sums.
 * - `day10-1-reference.ts` (`reference1`): `areas` floods the region from each
 *   robot it meets in reading order (a stack, neighbours up, down, left,
 *   right), collecting its robots and shelters. For each robot `distancesFrom`
 *   runs a full BFS over the whole area (a queue it walks while it grows), the
 *   costs are the BFS distances to each shelter, and `cheapestAssignment` (the
 *   Hungarian algorithm) pairs robots with shelters; with one of each it is
 *   that one distance. The product is a `bigint`.
 *
 * Part 2:
 * - `day10-2-arnau.ts` (`arnau2`): the same `splitColumns`; `evaluateMaze`
 *   runs the same BFS from the shelter but to the end (`while
 *   (candidates.length != 0)`), so every cell holds its distance to the
 *   shelter, for every maze of every region, before any search. Then, region
 *   by region, `solveMultipleMazes` runs an A* over every robot's position at
 *   once: a `MinPriorityQueue` (a binary heap, emulated here move for move,
 *   ties and all) ordered by `cost = steps + evaluation`, where `evaluation`
 *   is the largest of the robots' distances. Each dequeued candidate tries
 *   `dir` 0 to 3 (left, up, right, down, by `moveInMaze`'s chain), and returns
 *   as soon as a new candidate's `steps === cost` (every robot on its
 *   shelter); otherwise `addState` keys the positions with `JSON.stringify`
 *   and enqueues it unless `visited` already holds that key at a cost as low.
 *   With only the farthest robot steering, many states tie under the answer,
 *   so the queue grows into the thousands: the slow part, counted here.
 * - `day10-2-reference.ts` (`reference2`): each area becomes a `Machine`
 *   (`buildMachine` numbers the robot layouts it can reach, in BFS order, with
 *   a `next` table per direction U, D, L, R), `distancesToSheltered` runs a
 *   backward BFS per machine and `pairDistancesToSheltered` one per pair of
 *   machines run together; `lowerBound` is the largest of all those
 *   distances. Then an A* with a bucket per `f = steps + bound`, popped from
 *   its end, with `bestSteps` to drop stale entries; the first sheltered state
 *   popped is the answer.
 */
import type { Part } from "../../domain/day";

export type Variant = "arnau" | "reference";

/** The file a variant plays. There is no main file for day 10: the page's first solution is Arnau's. */
export const variantOf = (variant: string | undefined): Variant => (variant === "reference" ? "reference" : "arnau");

/** A region as the text gives it. */
export interface Region {
  lines: string[];
  h: number;
  w: number;
}

export function parseRegions(text: string): Region[] {
  return text.split("\n\n").map((block) => {
    const lines = block.split("\n");
    return { lines, h: lines.length, w: lines[0]?.length ?? 0 };
  });
}

// --- Arnau's mazes -------------------------------------------------------------------------------

const MAPING: Record<string, number> = { "#": -1, "@": -2, S: 0, ".": -3 };

/** One of the columns `splitColumns` looks at: row 1 has a `#` there, and whether every row has one too. */
export interface SeparationCheck {
  i: number;
  wall: boolean;
}

export interface ArnauMaze {
  /** The region's column of its left wall. */
  col0: number;
  w: number;
  h: number;
  /** The maze as numbers, before any search. */
  start: Int32Array;
}

/** `splitColumns`, as both of Arnau's files write it. */
export function splitColumns(region: Region): { mazes: ArnauMaze[]; checks: SeparationCheck[] } {
  const lines = region.lines;
  const separations = [0];
  const checks: SeparationCheck[] = [];
  const row1 = lines[1] ?? "";
  for (let i = 1; i < row1.length - 1; i++) {
    if (row1[i] === "#") {
      const wall = !lines.find((line) => line[i] !== "#");
      checks.push({ i, wall });
      if (wall) separations.push(i);
    }
  }
  separations.push(row1.length - 1);
  const mazes: ArnauMaze[] = [];
  for (let i = 1; i < separations.length; i++) {
    const col0 = separations[i - 1]!;
    const w = separations[i]! - col0 + 1;
    const h = lines.length;
    const start = new Int32Array(w * h);
    for (let r = 0; r < h; r++) {
      for (let c = 0; c < w; c++) start[r * w + c] = MAPING[lines[r]![col0 + c]!] ?? NaN;
    }
    mazes.push({ col0, w, h, start });
  }
  return { mazes, checks };
}

/** `nextSteps`: up, right, down, left. */
const ARNAU_STEPS: readonly [number, number][] = [
  [-1, 0],
  [0, 1],
  [1, 0],
  [0, -1],
];

/** One neighbour check of the BFS: `from` is the candidate, `to` the neighbour, `value` what the maze held there. */
export interface ArnauCheck {
  from: number;
  to: number;
  value: number;
  set: boolean;
}

export interface ArnauLevel {
  step: number;
  /** The candidates the level shifts, in order. */
  candidates: number[];
  /** Index of the level's first check in `checks`. */
  first: number;
  count: number;
}

export interface ArnauSearch {
  maze: ArnauMaze;
  levels: ArnauLevel[];
  checks: ArnauCheck[];
  /** The check that numbered each cell (-1: never), and the number. */
  setAt: Int32Array;
  /** The maze after the search. */
  values: Int32Array;
  /** `return step` (part 1); part 2's `evaluateMaze` returns nothing. */
  step: number;
}

/**
 * `solveMaze` (part 1, `toEnd` false: while `[1,1]` still holds -2) or
 * `evaluateMaze` (part 2, `toEnd` true: while there are candidates).
 */
export function arnauBfs(maze: ArnauMaze, toEnd: boolean): ArnauSearch {
  const { w, h } = maze;
  const values = Int32Array.from(maze.start);
  const setAt = new Int32Array(w * h).fill(-1);
  const candidates: number[] = [(h - 2) * w + (w - 2)];
  const exit = 1 * w + 1;
  const levels: ArnauLevel[] = [];
  const checks: ArnauCheck[] = [];
  let step = 0;
  while (toEnd ? candidates.length !== 0 : values[exit] === -2) {
    if (!toEnd && candidates.length === 0) throw new Error("The robot can't reach the shelter: solveMaze would loop forever");
    step++;
    const level: ArnauLevel = { step, candidates: [...candidates], first: checks.length, count: 0 };
    for (const candidate of level.candidates) {
      candidates.shift();
      const r = Math.floor(candidate / w);
      const c = candidate % w;
      for (const [dr, dc] of ARNAU_STEPS) {
        const nr = r + dr;
        const nc = c + dc;
        if (nr < 0 || nc < 0 || nr >= h || nc >= w) throw new Error("A maze without its outer wall");
        const neighbour = nr * w + nc;
        const value = values[neighbour]!;
        const set = value !== -1 && (value > step || value < -1);
        if (set) {
          values[neighbour] = step;
          setAt[neighbour] = checks.length;
          candidates.push(neighbour);
        }
        checks.push({ from: candidate, to: neighbour, value, set });
      }
    }
    level.count = checks.length - level.first;
    levels.push(level);
  }
  return { maze, levels, checks, setAt, values, step };
}

export interface Arnau1Region {
  region: Region;
  checks: SeparationCheck[];
  searches: ArnauSearch[];
  /** The region's `add`: its mazes' steps summed. */
  sum: number;
}

export interface Arnau1Model {
  kind: "arnau1";
  regions: Arnau1Region[];
  /** `mult` after each region. */
  products: number[];
  printed: string;
}

export function arnau1(text: string): Arnau1Model {
  const regions = parseRegions(text.trim()).map((region) => {
    const { mazes, checks } = splitColumns(region);
    const searches = mazes.map((m) => arnauBfs(m, false));
    // maps.reduce((add, map) => solveMaze(map) + add, 0)
    const sum = searches.reduce((add, s) => s.step + add, 0);
    return { region, checks, searches, sum };
  });
  const products: number[] = [];
  let mult = 1;
  for (const r of regions) products.push((mult = mult * r.sum));
  return { kind: "arnau1", regions, products, printed: String(mult) };
}

// --- the reference's part 1 ---------------------------------------------------------------------

export interface Area {
  robots: number[];
  shelters: number[];
  /** Cells in the order the stack pops them. */
  order: number[];
}

export interface Bfs {
  robot: number;
  /** Cells in queue order, the robot first. */
  order: number[];
  distance: Int32Array;
}

export interface Hungarian {
  costs: number[][];
  total: number;
  /** Rows (robots) and the column (shelter) each ends up with. */
  columnOfRow: number[];
}

export interface Reference1Area {
  area: Area;
  bfs: Bfs[];
  hungarian: Hungarian;
}

export interface Reference1Region {
  region: Region;
  areas: Reference1Area[];
  total: number;
}

export interface Reference1Model {
  kind: "reference1";
  regions: Reference1Region[];
  products: bigint[];
  printed: string;
}

/** `openNeighbors`: up, down, left, right, skipping `#` and the outside. */
function openNeighbors(grid: string[], width: number, cell: number): number[] {
  const row = Math.floor(cell / width);
  const column = cell % width;
  const out: number[] = [];
  for (const [nr, nc] of [
    [row - 1, column],
    [row + 1, column],
    [row, column - 1],
    [row, column + 1],
  ] as const) {
    const tile = grid[nr]?.[nc];
    if (tile !== undefined && tile !== "#") out.push(nr * width + nc);
  }
  return out;
}

export function referenceAreas(grid: string[], width: number): Area[] {
  const seen = new Uint8Array(grid.length * width);
  const found: Area[] = [];
  grid.forEach((line, row) => {
    for (let column = 0; column < width; column++) {
      const cell = row * width + column;
      if (line[column] !== "@" || seen[cell]) continue;
      const area: Area = { robots: [], shelters: [], order: [] };
      const stack = [cell];
      seen[cell] = 1;
      while (stack.length > 0) {
        const current = stack.pop()!;
        area.order.push(current);
        const tile = grid[Math.floor(current / width)]![current % width];
        if (tile === "@") area.robots.push(current);
        if (tile === "S") area.shelters.push(current);
        for (const neighbor of openNeighbors(grid, width, current)) {
          if (seen[neighbor]) continue;
          seen[neighbor] = 1;
          stack.push(neighbor);
        }
      }
      found.push(area);
    }
  });
  return found;
}

export function distancesFrom(grid: string[], width: number, start: number): Bfs {
  const distance = new Int32Array(grid.length * width).fill(-1);
  distance[start] = 0;
  const queue = [start];
  for (const cell of queue) {
    for (const neighbor of openNeighbors(grid, width, cell)) {
      if (distance[neighbor] !== -1) continue;
      distance[neighbor] = distance[cell]! + 1;
      queue.push(neighbor);
    }
  }
  return { robot: start, order: queue, distance };
}

/** `cheapestAssignment`, line for line. */
export function cheapestAssignment(costs: number[][]): Hungarian {
  const rows = costs.length;
  const columns = costs[0]!.length;
  if (rows > columns) throw new Error("More robots than shelters in one area");
  const rowPotential = new Array<number>(rows + 1).fill(0);
  const columnPotential = new Array<number>(columns + 1).fill(0);
  const rowOfColumn = new Array<number>(columns + 1).fill(0);
  const previousColumn = new Array<number>(columns + 1).fill(0);
  for (let row = 1; row <= rows; row++) {
    rowOfColumn[0] = row;
    let column = 0;
    const slack = new Array<number>(columns + 1).fill(Infinity);
    const used = new Array<boolean>(columns + 1).fill(false);
    do {
      used[column] = true;
      const currentRow = rowOfColumn[column]!;
      let delta = Infinity;
      let nextColumn = 0;
      for (let candidate = 1; candidate <= columns; candidate++) {
        if (used[candidate]) continue;
        const reduced = costs[currentRow - 1]![candidate - 1]! - rowPotential[currentRow]! - columnPotential[candidate]!;
        if (reduced < slack[candidate]!) {
          slack[candidate] = reduced;
          previousColumn[candidate] = column;
        }
        if (slack[candidate]! < delta) {
          delta = slack[candidate]!;
          nextColumn = candidate;
        }
      }
      for (let candidate = 0; candidate <= columns; candidate++) {
        if (used[candidate]) {
          rowPotential[rowOfColumn[candidate]!]! += delta;
          columnPotential[candidate]! -= delta;
        } else {
          slack[candidate]! -= delta;
        }
      }
      column = nextColumn;
    } while (rowOfColumn[column] !== 0);
    do {
      const before = previousColumn[column]!;
      rowOfColumn[column] = rowOfColumn[before]!;
      column = before;
    } while (column !== 0);
  }
  let total = 0;
  const columnOfRow = new Array<number>(rows).fill(-1);
  for (let column = 1; column <= columns; column++) {
    if (rowOfColumn[column] !== 0) {
      total += costs[rowOfColumn[column]! - 1]![column - 1]!;
      columnOfRow[rowOfColumn[column]! - 1] = column - 1;
    }
  }
  return { costs, total, columnOfRow };
}

export function reference1(text: string): Reference1Model {
  const regions = parseRegions(text).map((region) => {
    const grid = region.lines;
    const width = grid[0]!.length;
    const areas = referenceAreas(grid, width).map((area) => {
      const bfs = area.robots.map((robot) => distancesFrom(grid, width, robot));
      const costs = bfs.map((b) => area.shelters.map((shelter) => b.distance[shelter]!));
      return { area, bfs, hungarian: cheapestAssignment(costs) };
    });
    return { region, areas, total: areas.reduce((s, a) => s + a.hungarian.total, 0) };
  });
  const products: bigint[] = [];
  let product = 1n;
  for (const r of regions) products.push((product = product * BigInt(r.total)));
  return { kind: "reference1", regions, products, printed: product.toString() };
}

// --- Arnau's part 2 ------------------------------------------------------------------------------

/** `moveInMaze`'s displacement by `dir`: 1 up, 2 right, 3 down, anything else (0) left. */
export const ARNAU_DIRS: readonly [number, number][] = [
  [0, -1],
  [-1, 0],
  [0, 1],
  [1, 0],
];
export const ARNAU_DIR_NAMES = ["left", "up", "right", "down"] as const;

/** What `addState` (or the goal check before it) did with one `nextCandidate`. */
export const PUSHED = 0;
export const REJECTED = 1;
export const GOAL = 2;
export const NOT_TRIED = 3;

export interface Arnau2Region {
  region: Region;
  checks: SeparationCheck[];
  evaluations: ArnauSearch[];
  /** Maze cells of every state ever made (`n` per state), its `steps` and `cost`. */
  n: number;
  positions: Int32Array;
  steps: Int32Array;
  cost: Int32Array;
  /** The states `dequeue` returns, in order (indices into the arrays above). */
  dequeued: Int32Array;
  /** Per dequeue and `dir`: PUSHED, REJECTED, GOAL or NOT_TRIED; and the state it made. */
  outcome: Int8Array;
  child: Int32Array;
  /** After each dequeue's four `dir`: `candidates.size()`, `visited.size` and enqueues so far. */
  queueSize: Int32Array;
  visitedSize: Int32Array;
  enqueued: Int32Array;
  /** `JSON.stringify` calls (`stateKey`) after each dequeue's four `dir`. */
  keys: Int32Array;
  answer: number;
  /** The state that met `steps === cost`. */
  goal: number;
  /** Positions the robots can be in, all mazes together: the product of their open cells. */
  jointSize: number;
}

export interface Arnau2Model {
  kind: "arnau2";
  regions: Arnau2Region[];
  products: number[];
  printed: string;
}

/** A growable Int32Array. */
class Ints {
  data = new Int32Array(1024);
  length = 0;
  push(v: number) {
    if (this.length === this.data.length) {
      const bigger = new Int32Array(this.data.length * 2);
      bigger.set(this.data);
      this.data = bigger;
    }
    this.data[this.length++] = v;
  }
  done() {
    return this.data.slice(0, this.length);
  }
}

/** Upper limit on dequeues, so a hand-made input can't freeze the page. */
const MAX_DEQUEUES = 600_000;

/**
 * `solveMultipleMazes`. The heap is `@datastructures-js/heap`'s, step for
 * step: `insert` bubbles up while the parent's cost is strictly larger;
 * `extractRoot` moves the last node to the top and sinks it towards the left
 * child unless the right one is strictly cheaper. `JSON.stringify(positions)`
 * is a one-to-one key, so a number (mixed radix of the cells) stands in for it.
 */
function solveMultipleMazes(mazes: Int32Array[], ws: number[]): Omit<Arnau2Region, "region" | "checks" | "evaluations" | "jointSize"> {
  const n = mazes.length;
  const sizes = mazes.map((m) => m.length);
  const big = sizes.reduce((p, s) => p * s, 1) > Number.MAX_SAFE_INTEGER;
  const positions = new Ints();
  const steps = new Ints();
  const cost = new Ints();
  const keyOf = (state: number): number | string => {
    if (big) return Array.from(positions.data.subarray(state * n, state * n + n)).join(",");
    let key = 0;
    for (let i = 0; i < n; i++) key = key * sizes[i]! + positions.data[state * n + i]!;
    return key;
  };
  // formatCadidate: cost = Math.max(...evaluations) + steps.
  const make = (cells: number[], s: number): number => {
    const id = steps.length;
    let evaluation = -Infinity;
    for (let i = 0; i < n; i++) {
      positions.push(cells[i]!);
      evaluation = Math.max(evaluation, mazes[i]![cells[i]!]!);
    }
    steps.push(s);
    cost.push(evaluation + s);
    return id;
  };
  const heap: number[] = [];
  const costOf = (id: number) => cost.data[id]!;
  const insert = (id: number) => {
    heap.push(id);
    let child = heap.length - 1;
    let parent = Math.floor((child - 1) / 2);
    while (parent >= 0 && costOf(heap[parent]!) > costOf(heap[child]!)) {
      [heap[parent], heap[child]] = [heap[child]!, heap[parent]!];
      child = parent;
      parent = Math.floor((child - 1) / 2);
    }
  };
  const childOf = (parent: number) => {
    const left = parent * 2 + 1;
    const right = parent * 2 + 2;
    const hasLeft = left < heap.length;
    const hasRight = right < heap.length;
    if (!hasLeft && !hasRight) return -1;
    if (!hasLeft) return right;
    if (!hasRight) return left;
    return costOf(heap[left]!) > costOf(heap[right]!) ? right : left;
  };
  const extractRoot = (): number => {
    const root = heap[0]!;
    heap[0] = heap[heap.length - 1]!;
    heap.pop();
    let parent = 0;
    let child = childOf(parent);
    while (child >= 0 && parent < heap.length && costOf(heap[parent]!) > costOf(heap[child]!)) {
      [heap[parent], heap[child]] = [heap[child]!, heap[parent]!];
      parent = child;
      child = childOf(parent);
    }
    return root;
  };

  const visited = new Map<number | string, number>();
  let enqueues = 0;
  let keys = 0;
  const addState = (id: number): boolean => {
    const key = keyOf(id);
    keys++;
    const known = visited.get(key);
    if (known !== undefined && known <= cost.data[id]!) return false;
    visited.set(key, cost.data[id]!);
    insert(id);
    enqueues++;
    return true;
  };

  const dequeued = new Ints();
  const outcome: number[] = [];
  const child = new Ints();
  const queueSize = new Ints();
  const visitedSize = new Ints();
  const enqueued = new Ints();
  const keyCalls = new Ints();
  addState(make(mazes.map((_, i) => 1 * ws[i]! + 1), 0));
  const cells = new Array<number>(n);
  while (heap.length > 0) {
    if (dequeued.length >= MAX_DEQUEUES) throw new Error("Too many states for the browser");
    const candidate = extractRoot();
    dequeued.push(candidate);
    keys++; // const key = stateKey(candidate.positions);
    let goal = -1;
    for (let dir = 0; dir < 4; dir++) {
      if (goal >= 0) {
        outcome.push(NOT_TRIED);
        child.push(-1);
        continue;
      }
      const [dr, dc] = ARNAU_DIRS[dir]!;
      for (let i = 0; i < n; i++) {
        const pos = positions.data[candidate * n + i]!;
        const next = pos + dr * ws[i]! + dc;
        cells[i] = mazes[i]![next] === -1 ? pos : next;
      }
      const id = make(cells, steps.data[candidate]! + 1);
      child.push(id);
      if (steps.data[id] === cost.data[id]) {
        outcome.push(GOAL);
        goal = id;
        continue;
      }
      outcome.push(addState(id) ? PUSHED : REJECTED);
    }
    queueSize.push(heap.length);
    visitedSize.push(visited.size);
    enqueued.push(enqueues);
    keyCalls.push(keys);
    if (goal >= 0) {
      return {
        n,
        positions: positions.done(),
        steps: steps.done(),
        cost: cost.done(),
        dequeued: dequeued.done(),
        outcome: Int8Array.from(outcome),
        child: child.done(),
        queueSize: queueSize.done(),
        visitedSize: visitedSize.done(),
        enqueued: enqueued.done(),
        keys: keyCalls.done(),
        answer: steps.data[goal]!,
        goal,
      };
    }
  }
  throw new Error("solveMultipleMazes returns 0: no way to shelter every robot");
}

export function arnau2(text: string): Arnau2Model {
  const split = parseRegions(text.trim()).map((region) => ({ region, ...splitColumns(region) }));
  // maps.forEach(mazes => mazes.forEach(maze => evaluateMaze(maze))): every region first.
  const evaluated = split.map((s) => ({ ...s, evaluations: s.mazes.map((m) => arnauBfs(m, true)) }));
  const regions = evaluated.map(({ region, checks, evaluations }) => {
    const search = solveMultipleMazes(
      evaluations.map((e) => e.values),
      evaluations.map((e) => e.maze.w),
    );
    const jointSize = evaluations.reduce((p, e) => p * e.values.filter((v) => v >= 0).length, 1);
    return { region, checks, evaluations, jointSize, ...search };
  });
  const products: number[] = [];
  let mult = 1;
  // maps.reduce((mult, mazes) => solveMultipleMazes(mazes) * mult, 1)
  for (const r of regions) products.push((mult = r.answer * mult));
  return { kind: "arnau2", regions, products, printed: String(mult) };
}

// --- the reference's part 2 ----------------------------------------------------------------------

export const UP = 0;
export const DOWN = 1;
export const LEFT = 2;
export const RIGHT = 3;
export const REFERENCE_DIR_NAMES = ["UP", "DOWN", "LEFT", "RIGHT"] as const;
const PAIR_TABLE_LIMIT = 1 << 22;

export interface Machine {
  size: number;
  next: Int32Array;
  sheltered: boolean[];
  /** Each state's robots (region cells), sorted. */
  layouts: number[][];
}

function step(region: Region, cell: number, direction: number): number {
  const width = region.w;
  const row = Math.floor(cell / width);
  const column = cell % width;
  const [nr, nc] = direction === UP ? [row - 1, column] : direction === DOWN ? [row + 1, column] : direction === LEFT ? [row, column - 1] : [row, column + 1];
  const tile = region.lines[nr]?.[nc];
  return tile === undefined || tile === "#" ? cell : nr * width + nc;
}

const tileAt = (region: Region, cell: number) => region.lines[Math.floor(cell / region.w)]![cell % region.w]!;

export interface FloodArea {
  robots: number[];
  /** Cells in the order the stack pops them. */
  order: number[];
}

export function areasWithRobots(region: Region): FloodArea[] {
  const area = new Int32Array(region.h * region.w).fill(-1);
  const found: FloodArea[] = [];
  for (let cell = 0; cell < area.length; cell++) {
    if (tileAt(region, cell) !== "@" || area[cell] !== -1) continue;
    const robots: number[] = [];
    const order: number[] = [];
    const stack = [cell];
    area[cell] = found.length;
    while (stack.length > 0) {
      const current = stack.pop()!;
      order.push(current);
      if (tileAt(region, current) === "@") robots.push(current);
      for (let direction = 0; direction < 4; direction++) {
        const neighbor = step(region, current, direction);
        if (neighbor !== current && area[neighbor] === -1) {
          area[neighbor] = found.length;
          stack.push(neighbor);
        }
      }
    }
    found.push({ robots: robots.sort((a, b) => a - b), order });
  }
  return found;
}

function broadcast(region: Region, robots: number[], direction: number): number[] {
  const occupied = new Set(robots);
  const frontFirst = direction === UP || direction === LEFT ? robots : robots.toReversed();
  for (const robot of frontFirst) {
    const target = step(region, robot, direction);
    if (!occupied.has(target)) {
      occupied.delete(robot);
      occupied.add(target);
    }
  }
  return [...occupied].sort((a, b) => a - b);
}

export function buildMachine(region: Region, startRobots: number[]): Machine {
  const layouts = [startRobots];
  const indexOf = new Map([[startRobots.join(","), 0]]);
  const next: number[] = [];
  for (let state = 0; state < layouts.length; state++) {
    for (let direction = 0; direction < 4; direction++) {
      const moved = broadcast(region, layouts[state]!, direction);
      const key = moved.join(",");
      let target = indexOf.get(key);
      if (target === undefined) {
        target = layouts.length;
        indexOf.set(key, target);
        layouts.push(moved);
      }
      next.push(target);
    }
  }
  return {
    size: layouts.length,
    next: Int32Array.from(next),
    sheltered: layouts.map((robots) => robots.every((cell) => tileAt(region, cell) === "S")),
    layouts,
  };
}

function predecessors(machine: Machine): { start: Int32Array; states: Int32Array } {
  const start = new Int32Array(machine.size * 4 + 1);
  for (let slot = 0; slot < machine.size * 4; slot++) start[machine.next[slot]! * 4 + (slot % 4) + 1]!++;
  for (let slot = 0; slot < machine.size * 4; slot++) start[slot + 1]! += start[slot]!;
  const filled = start.slice(0, -1);
  const states = new Int32Array(machine.size * 4);
  for (let slot = 0; slot < machine.size * 4; slot++) states[filled[machine.next[slot]! * 4 + (slot % 4)]!++] = Math.floor(slot / 4);
  return { start, states };
}

export function distancesToSheltered(machine: Machine): Int32Array {
  const previous = predecessors(machine);
  const distance = new Int32Array(machine.size).fill(-1);
  const queue = new Int32Array(machine.size);
  let tail = 0;
  for (let state = 0; state < machine.size; state++) {
    if (machine.sheltered[state]) {
      distance[state] = 0;
      queue[tail++] = state;
    }
  }
  for (let head = 0; head < tail; head++) {
    const state = queue[head]!;
    for (let slot = state * 4; slot < state * 4 + 4; slot++) {
      for (let p = previous.start[slot]!; p < previous.start[slot + 1]!; p++) {
        const before = previous.states[p]!;
        if (distance[before] !== -1) continue;
        distance[before] = distance[state]! + 1;
        queue[tail++] = before;
      }
    }
  }
  return distance;
}

export function pairDistancesToSheltered(first: Machine, second: Machine): Int32Array {
  const previousFirst = predecessors(first);
  const previousSecond = predecessors(second);
  const distance = new Int32Array(first.size * second.size).fill(-1);
  const queue = new Int32Array(first.size * second.size);
  let tail = 0;
  for (let a = 0; a < first.size; a++) {
    if (!first.sheltered[a]) continue;
    for (let b = 0; b < second.size; b++) {
      if (!second.sheltered[b]) continue;
      distance[a * second.size + b] = 0;
      queue[tail++] = a * second.size + b;
    }
  }
  for (let head = 0; head < tail; head++) {
    const pair = queue[head]!;
    const a = Math.floor(pair / second.size);
    const b = pair - a * second.size;
    for (let direction = 0; direction < 4; direction++) {
      const slotA = a * 4 + direction;
      const slotB = b * 4 + direction;
      for (let pa = previousFirst.start[slotA]!; pa < previousFirst.start[slotA + 1]!; pa++) {
        const row = previousFirst.states[pa]! * second.size;
        for (let pb = previousSecond.start[slotB]!; pb < previousSecond.start[slotB + 1]!; pb++) {
          const before = row + previousSecond.states[pb]!;
          if (distance[before] !== -1) continue;
          distance[before] = distance[pair]! + 1;
          queue[tail++] = before;
        }
      }
    }
  }
  return distance;
}

/** What the A* did with one direction of a popped state. */
export const SKIP_BEST = 0;
export const SKIP_INFINITE = 1;
export const QUEUED = 2;

export interface ReferencePop {
  states: number[];
  steps: number;
  f: number;
  /** `bestSteps` holds fewer steps: `continue` before anything else. */
  stale: boolean;
  sheltered: boolean;
  /** Per direction (U, D, L, R) when expanded. */
  moves?: { states: number[]; outcome: number; bound: number }[];
  /** `buckets` entries waiting after this pop's pushes, and `bestSteps.size`. */
  waiting: number;
  known: number;
}

export interface PairBound {
  i: number;
  j: number;
  table: Int32Array;
}

export interface Reference2Region {
  region: Region;
  areas: FloodArea[];
  machines: Machine[];
  singleBounds: Int32Array[];
  pairBounds: PairBound[];
  /** Pairs left without a table (joint size over PAIR_TABLE_LIMIT). */
  skippedPairs: number;
  startBound: number;
  pops: ReferencePop[];
  pushes: number;
  answer: number;
}

export interface Reference2Model {
  kind: "reference2";
  regions: Reference2Region[];
  products: bigint[];
  printed: string;
}

export function referenceBound(r: Pick<Reference2Region, "singleBounds" | "pairBounds" | "machines">, states: number[]): number {
  let bound = 0;
  for (let i = 0; i < r.singleBounds.length; i++) {
    const distance = r.singleBounds[i]![states[i]!]!;
    if (distance === -1) return Infinity;
    bound = Math.max(bound, distance);
  }
  for (const { i, j, table } of r.pairBounds) {
    const distance = table[states[i]! * r.machines[j]!.size + states[j]!]!;
    if (distance === -1) return Infinity;
    bound = Math.max(bound, distance);
  }
  return bound;
}

const MAX_POPS = 400_000;

function fewestBroadcasts(region: Region): Reference2Region {
  const areas = areasWithRobots(region);
  const machines = areas.map((a) => buildMachine(region, a.robots));
  const singleBounds = machines.map(distancesToSheltered);
  let skippedPairs = 0;
  const pairBounds: PairBound[] = [];
  machines.forEach((first, i) =>
    machines.slice(i + 1).forEach((second, offset) => {
      if (first.size * second.size <= PAIR_TABLE_LIMIT) pairBounds.push({ i, j: i + 1 + offset, table: pairDistancesToSheltered(first, second) });
      else skippedPairs++;
    }),
  );
  const tables = { singleBounds, pairBounds, machines };
  const lowerBound = (states: number[]) => referenceBound(tables, states);

  const jointSize = machines.reduce((p, m) => p * m.size, 1);
  const keyOf = jointSize > Number.MAX_SAFE_INTEGER ? (s: number[]) => s.join(",") : (s: number[]) => s.reduce((key, state, i) => key * machines[i]!.size + state, 0);
  const start = machines.map(() => 0);
  const bestSteps = new Map<number | string, number>([[keyOf(start), 0]]);
  const buckets: { states: number[]; steps: number }[][] = [];
  const startBound = lowerBound(start);
  buckets[startBound] = [{ states: start, steps: 0 }];
  let waiting = 1;
  let pushes = 0;
  const pops: ReferencePop[] = [];
  for (let f = 0; f < buckets.length; f++) {
    const bucket = buckets[f];
    while (bucket?.length) {
      if (pops.length >= MAX_POPS) throw new Error("Too many states for the browser");
      const { states, steps } = bucket.pop()!;
      waiting--;
      const pop: ReferencePop = { states, steps, f, stale: false, sheltered: false, waiting, known: bestSteps.size };
      pops.push(pop);
      if (bestSteps.get(keyOf(states))! < steps) {
        pop.stale = true;
        continue;
      }
      if (states.every((state, i) => machines[i]!.sheltered[state])) {
        pop.sheltered = true;
        return { region, areas, machines, singleBounds, pairBounds, skippedPairs, startBound, pops, pushes, answer: steps };
      }
      pop.moves = [];
      for (let direction = 0; direction < 4; direction++) {
        const nextStates = states.map((state, i) => machines[i]!.next[state * 4 + direction]!);
        const key = keyOf(nextStates);
        if ((bestSteps.get(key) ?? Infinity) <= steps + 1) {
          pop.moves.push({ states: nextStates, outcome: SKIP_BEST, bound: NaN });
          continue;
        }
        const bound = lowerBound(nextStates);
        if (bound === Infinity) {
          pop.moves.push({ states: nextStates, outcome: SKIP_INFINITE, bound });
          continue;
        }
        bestSteps.set(key, steps + 1);
        (buckets[steps + 1 + bound] ??= []).push({ states: nextStates, steps: steps + 1 });
        waiting++;
        pushes++;
        pop.moves.push({ states: nextStates, outcome: QUEUED, bound });
      }
      pop.waiting = waiting;
      pop.known = bestSteps.size;
    }
  }
  throw new Error("These robots can never all be sheltered at once");
}

export function reference2(text: string): Reference2Model {
  const regions = parseRegions(text).map(fewestBroadcasts);
  const products: bigint[] = [];
  let product = 1n;
  for (const r of regions) products.push((product = product * BigInt(r.answer)));
  return { kind: "reference2", regions, products, printed: product.toString() };
}

// --- picking the model ---------------------------------------------------------------------------

export type Day10Model = Arnau1Model | Reference1Model | Arnau2Model | Reference2Model;

export function solve(text: string, part: Part, variant: string | undefined): Day10Model {
  const v = variantOf(variant);
  if (part === 1) return v === "arnau" ? arnau1(text) : reference1(text);
  return v === "arnau" ? arnau2(text) : reference2(text);
}
