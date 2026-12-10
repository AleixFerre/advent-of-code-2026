/**
 * Day 9, solved step by step the way each solution file does it, so the
 * visualization can replay any instant. Pure: no DOM.
 *
 * Both files settle a damaged tile (`.`) when two of its four sides are known
 * to link (a neighbouring trace pointing at it) or two are known not to (the
 * edge, an obstruction, or a trace pointing away), and both only look again
 * at the neighbours of a tile they just settled. They differ in how they get
 * there and in what each look costs:
 *
 * - `day9-1-arnau.ts` (`arnau`): `mainboard` is an array of `Connections`
 *   (`#` is -1, `.` 0, a trace its N E S W bits, 8 4 2 1). `mainboard.forEach`
 *   calls `setCandidate(i)` on every tile in reading order. A call returns at
 *   once unless `mainboard[pos]` is 0; otherwise `blocksAndConnects` builds
 *   `conns` ([N,E,S,W], each 1 links, -1 blocks, 0 unknown) through
 *   `lookAround`, `isCandidate` counts them (`c === 2 || b === 2`) and
 *   `candidateBinarization` picks the shape (the blocked pair first, then the
 *   linked pair), checking it with `Object.values(Connections).includes(bits)`,
 *   a new array of 8 every time. Then it recurses, depth first, into every
 *   tile `findNeighbours` gives, known or not, in the order up, `pos+1`,
 *   `pos+width`, left. `findNeighbours` tests the row (`x`) for the right
 *   neighbour and the column (`y !== width`, always true) for the one below:
 *   on the last row the right neighbour is never called, from the last
 *   column `pos+1` is the next row's first tile, and from the last row
 *   `pos+width` is past the end (`undefined`, which returns).
 * - `day9-1-reference.ts` (`reference`): a board framed by obstructions;
 *   every UNKNOWN tile is pushed on `pending` in index order, then the stack
 *   is popped from the top (so from the bottom-right corner backwards). A pop
 *   of a tile already settled `continue`s; otherwise `deduceShape` reads the
 *   four neighbours into `known`, `linked` and `blocked` masks (UP 1, RIGHT 2,
 *   DOWN 4, LEFT 8) and checks `linked` first, then `blocked`. A settled tile
 *   pushes only its neighbours that are still UNKNOWN.
 *
 * Both then add up each known trace's base time × (1 + row + 1000 × column)
 * in reading order: Arnau's `mainboard.reduce` with `printTimeValue`, the
 * reference's `totalPrintTime`.
 */

/** Sides as drawn: the reference's own bits (UP 1, RIGHT 2, DOWN 4, LEFT 8). */
export const UP = 1;
export const RIGHT = 2;
export const DOWN = 4;
export const LEFT = 8;

/** Base print time of a trace, by its sides. */
export const BASE_TIME: Readonly<Record<number, number>> = { [UP | DOWN]: 2, [LEFT | RIGHT]: 3, [DOWN | RIGHT]: 5, [DOWN | LEFT]: 7, [UP | RIGHT]: 11, [UP | LEFT]: 13 };
export const CHAR_OF: Readonly<Record<number, string>> = { [UP | DOWN]: "|", [LEFT | RIGHT]: "-", [DOWN | RIGHT]: "F", [DOWN | LEFT]: "7", [UP | RIGHT]: "L", [UP | LEFT]: "J" };

/** The board as drawn: `rows` × `cols`, row-major. */
export interface Board {
  rows: number;
  cols: number;
  /** Each tile's character as read. */
  chars: string[];
}

export function readBoard(text: string): Board {
  const lines = text.split("\n");
  const cols = lines[0]?.length ?? 0;
  const chars: string[] = [];
  for (const line of lines) for (let c = 0; c < cols; c++) chars.push(line[c] ?? " ");
  return { rows: lines.length, cols, chars };
}

/** One tile the sum adds, in reading order. */
export interface Add {
  /** Board position (row × cols + col). */
  pos: number;
  /** Base time (2..13) and position factor. */
  base: number;
  factor: number;
  /** The total once this tile is added. */
  total: number;
}

// --- day9-1-arnau.ts --------------------------------------------------------------

/** Arnau's `Connections`: N E S W as bits 8 4 2 1, `#` -1, `.` 0. */
export const CONNECTIONS: Readonly<Record<string, number>> = { ".": 0b0000, "#": -1, F: 0b0110, "7": 0b0011, L: 0b1100, J: 0b1001, "|": 0b1010, "-": 0b0101 };
/** `Object.values(Connections)`, in the order the runtime gives it: the key "7" is an array index, so it comes first. */
export const CONNECTION_VALUES: readonly number[] = Object.values(CONNECTIONS);
/** Arnau's `Values`: base time by his bits. */
export const ARNAU_VALUES: Readonly<Record<number, number>> = { 0b0110: 5, 0b0011: 7, 0b1100: 11, 0b1001: 13, 0b1010: 2, 0b0101: 3 };

/** Arnau's bits (N 8, E 4, S 2, W 1) as drawn sides. */
export function sidesOfArnau(bits: number): number {
  return (bits & 8 ? UP : 0) | (bits & 4 ? RIGHT : 0) | (bits & 2 ? DOWN : 0) | (bits & 1 ? LEFT : 0);
}

/** One `setCandidate(pos)` call. */
export interface ArnauCall {
  pos: number;
  /** The call that made this one (-1: `mainboard.forEach`). */
  parent: number;
  /** The `forEach` index `i` this call descends from. */
  sweep: number;
  /** Calls above this one on the stack (0 for the `forEach` call). */
  depth: number;
  /** `mainboard[pos]` when the call starts: `undefined` past the end. It only goes on when it is 0. */
  value: number | undefined;
  /** `blocksAndConnects(pos)`, [N, E, S, W]: 1 links, -1 blocks, 0 unknown. */
  conns?: [number, number, number, number];
  /** `lookAround(pos)`: what `blocksAndConnects` read, [N, E, S, W]. */
  around?: [number, number, number, number];
  /** `isCandidate`'s counts. */
  c?: number;
  b?: number;
  /** `candidateBinarization`: whether two sides are blocked, the bits and where `includes` found them. */
  limitTypeBlocked?: boolean;
  bits?: number;
  foundAt?: number;
  /** `findNeighbours(pos)`, in its order. */
  neighbours?: number[];
  /** Index of the last call this one made, directly or not (itself if none). */
  end: number;
}

export interface ArnauModel {
  kind: "arnau";
  board: Board;
  /** `length` (newlines: the last row's `x`) and `width`. */
  length: number;
  width: number;
  calls: ArnauCall[];
  /** Index of the call that settled each tile (-1: never). */
  settledBy: Int32Array;
  /** `mainboard` at the end, Arnau's values. */
  final: (number | undefined)[];
  adds: Add[];
  printTime: number;
  counts: { calls: number; returned: number; outside: number; looks: number; settled: number; maxDepth: number };
}

/** `day9-1-arnau.ts`, line by line. */
export function arnau(text: string): ArnauModel {
  const board = readBoard(text);
  const file = String(text).trim();
  const length = (file.match(/\n/g) ?? "").length;
  const width = file.indexOf("\n") || 1;
  const input = file.replaceAll("\n", "");
  const mainboard: (number | undefined)[] = [...input].map((a) => CONNECTIONS[a]);
  const calls: ArnauCall[] = [];
  const settledBy = new Int32Array(mainboard.length).fill(-1);
  let maxDepth = 0;

  const findNeighbours = (pos: number): number[] => {
    const neighbours: number[] = [];
    const x = Math.trunc(pos / width);
    const y = pos % width;
    if (x !== 0) neighbours.push(pos - width);
    if (x !== length) neighbours.push(pos + 1);
    if (y !== width) neighbours.push(pos + width);
    if (y !== 0) neighbours.push(pos - 1);
    return neighbours;
  };
  const lookAround = (pos: number): [number, number, number, number] => {
    const x = Math.trunc(pos / width);
    const y = pos % width;
    const N = x === 0 ? -1 : mainboard[pos - width]!;
    const S = x === length ? -1 : mainboard[pos + width]!;
    const E = y === width - 1 ? -1 : mainboard[pos + 1]!;
    const W = y === 0 ? -1 : mainboard[pos - 1]!;
    return [N, E, S, W];
  };
  const blockOrConnect = (tile: number, dir: number): number => {
    if (tile === -1) return -1;
    if (tile === 0) return 0;
    return (tile & (1 << (3 - dir))) === 0 ? -1 : 1;
  };

  const setCandidate = (pos: number, parent: number, sweep: number, depth: number) => {
    const k = calls.length;
    const call: ArnauCall = { pos, parent, sweep, depth, value: mainboard[pos], end: k };
    calls.push(call);
    maxDepth = Math.max(maxDepth, depth);
    if (mainboard[pos] !== 0) return;
    const around = lookAround(pos);
    const conns: [number, number, number, number] = [blockOrConnect(around[0], 2), blockOrConnect(around[1], 3), blockOrConnect(around[2], 0), blockOrConnect(around[3], 1)];
    let c = 0;
    let b = 0;
    conns.forEach((conn) => {
      conn === 1 ? c++ : conn === 0 ? 0 : b++;
    });
    Object.assign(call, { around, conns, c, b });
    if (!(c === 2 || b === 2)) return;
    const limitTypeBlocked = conns.reduce((add, x) => (x === -1 ? add + 1 : add), 0) === 2;
    const bits = limitTypeBlocked
      ? (conns[3] === -1 ? 0 : 1) + (conns[2] === -1 ? 0 : 1) * 2 + (conns[1] === -1 ? 0 : 1) * 4 + (conns[0] === -1 ? 0 : 1) * 8
      : (conns[3] === 1 ? 1 : 0) + (conns[2] === 1 ? 1 : 0) * 2 + (conns[1] === 1 ? 1 : 0) * 4 + (conns[0] === 1 ? 1 : 0) * 8;
    const foundAt = CONNECTION_VALUES.indexOf(bits);
    mainboard[pos] = foundAt >= 0 ? bits : 0;
    settledBy[pos] = k;
    const neighbours = findNeighbours(pos);
    Object.assign(call, { limitTypeBlocked, bits, foundAt, neighbours });
    neighbours.forEach((neigbour) => setCandidate(neigbour, k, sweep, depth + 1));
    call.end = calls.length - 1;
  };

  mainboard.forEach((_, i) => setCandidate(i, -1, i, 0));

  const adds: Add[] = [];
  let printTime = 0;
  mainboard.forEach((n, i) => {
    if (n === undefined || !(n in ARNAU_VALUES)) return;
    const x = Math.trunc(i / width);
    const y = i % width;
    const base = ARNAU_VALUES[n]!;
    const factor = 1 + x + y * 1000;
    printTime += factor * base;
    adds.push({ pos: i, base, factor, total: printTime });
  });

  const returned = calls.filter((c) => c.value !== 0).length;
  const outside = calls.filter((c) => c.value === undefined).length;
  const looks = calls.length - returned;
  const settled = calls.filter((c) => c.bits !== undefined).length;
  return {
    kind: "arnau",
    board,
    length,
    width,
    calls,
    settledBy,
    final: mainboard,
    adds,
    printTime,
    counts: { calls: calls.length, returned, outside, looks, settled, maxDepth },
  };
}

/** The calls on the stack while call `k` runs, from the `forEach` one down to `k`. */
export function arnauStack(m: ArnauModel, k: number): number[] {
  const stack: number[] = [];
  for (let j = k; j >= 0; j = m.calls[j]!.parent) stack.push(j);
  return stack.reverse();
}

// --- day9-1-reference.ts -----------------------------------------------------------

export const UNKNOWN = 0;
export const OBSTRUCTION = 16;
const ALL_SIDES = UP | RIGHT | DOWN | LEFT;

const TILE_OF_CHAR = new Uint8Array(128).fill(OBSTRUCTION);
TILE_OF_CHAR[".".charCodeAt(0)] = UNKNOWN;
TILE_OF_CHAR["|".charCodeAt(0)] = UP | DOWN;
TILE_OF_CHAR["-".charCodeAt(0)] = LEFT | RIGHT;
TILE_OF_CHAR["F".charCodeAt(0)] = DOWN | RIGHT;
TILE_OF_CHAR["7".charCodeAt(0)] = DOWN | LEFT;
TILE_OF_CHAR["L".charCodeAt(0)] = UP | RIGHT;
TILE_OF_CHAR["J".charCodeAt(0)] = UP | LEFT;

const bitCount = (mask: number): number => (mask & 1) + ((mask >> 1) & 1) + ((mask >> 2) & 1) + ((mask >> 3) & 1);

/** One `pending[--size]`. */
export interface ReferencePop {
  index: number;
  /** Board position of `index`. */
  pos: number;
  /** `size` after the pop. */
  size: number;
  /** The tile was settled after it was pushed: `continue`. */
  stale: boolean;
  /** `deduceShape`: the four neighbours' tiles and the masks. */
  around?: [number, number, number, number];
  known?: number;
  linked?: number;
  blocked?: number;
  /** What `deduceShape` returned (UNKNOWN: not settled yet). */
  shape?: number;
  /** Which rule returned it: `bitCount(linked) === 2` or `bitCount(blocked) === 2`. */
  rule?: "linked" | "blocked";
  /** The neighbours pushed, in `neighbourOffsets` order, with `size` after each push. */
  pushed?: { index: number; pos: number; size: number }[];
}

/** One entry of `pending`: when it went on and came off. */
export interface PendingEntry {
  pos: number;
  index: number;
  /** Slot in `pending` (its `size` before the push). */
  slot: number;
  /** Pushed before pop `pushedAt` (-1: in the first loop). */
  pushedAt: number;
  /** The pop that takes it off. */
  poppedAt: number;
}

export interface ReferenceModel {
  kind: "reference";
  board: Board;
  rows: number;
  cols: number;
  stride: number;
  /** The first loop's pushes, in order: board positions. */
  initial: number[];
  pops: ReferencePop[];
  entries: PendingEntry[];
  /** Index of the pop that settled each tile (-1: never). */
  settledBy: Int32Array;
  /** Each tile's final value, by board position (UNKNOWN, OBSTRUCTION or its sides). */
  final: number[];
  adds: Add[];
  total: number;
  counts: { pushes: number; pops: number; stale: number; looks: number; settled: number; maxSize: number };
}

/** `day9-1-reference.ts`, line by line. */
export function reference(input: string): ReferenceModel {
  const board = readBoard(input);
  const firstBreak = input.indexOf("\n");
  const cols = firstBreak === -1 ? input.length : firstBreak;
  const rows = (input.length + 1) / (cols + 1);
  const stride = cols + 2;
  const tiles = new Uint8Array((rows + 2) * stride).fill(OBSTRUCTION);
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      tiles[(row + 1) * stride + col + 1] = TILE_OF_CHAR[input.charCodeAt(row * (cols + 1) + col)]!;
    }
  }
  const R = Math.floor(rows);
  const posOf = (index: number) => (Math.floor(index / stride) - 1) * cols + (index % stride) - 1;
  const neighbourOffsets = [-stride, 1, stride, -1];
  const pending: number[] = [];
  const slotEntry: number[] = [];
  const entries: PendingEntry[] = [];
  const initial: number[] = [];
  const pops: ReferencePop[] = [];
  const settledBy = new Int32Array(R * cols).fill(-1);
  let size = 0;
  let maxSize = 0;
  let pushes = 0;
  const push = (index: number, at: number) => {
    entries.push({ pos: posOf(index), index, slot: size, pushedAt: at, poppedAt: -1 });
    slotEntry[size] = entries.length - 1;
    pending[size++] = index;
    pushes++;
    maxSize = Math.max(maxSize, size);
  };
  for (let index = 0; index < tiles.length; index++) {
    if (tiles[index] === UNKNOWN) {
      push(index, -1);
      initial.push(posOf(index));
    }
  }
  let stale = 0;
  let looks = 0;
  let settled = 0;
  while (size > 0) {
    const index = pending[--size]!;
    entries[slotEntry[size]!]!.poppedAt = pops.length;
    const pop: ReferencePop = { index, pos: posOf(index), size, stale: false };
    pops.push(pop);
    if (tiles[index] !== UNKNOWN) {
      pop.stale = true;
      stale++;
      continue;
    }
    looks++;
    const up = tiles[index - stride]!;
    const right = tiles[index + 1]!;
    const down = tiles[index + stride]!;
    const left = tiles[index - 1]!;
    const known = (up ? UP : 0) | (right ? RIGHT : 0) | (down ? DOWN : 0) | (left ? LEFT : 0);
    const linked = (up & DOWN ? UP : 0) | (right & LEFT ? RIGHT : 0) | (down & UP ? DOWN : 0) | (left & RIGHT ? LEFT : 0);
    const blocked = known & ~linked;
    let shape = UNKNOWN;
    let rule: ReferencePop["rule"];
    if (bitCount(linked) === 2) {
      shape = linked;
      rule = "linked";
    } else if (bitCount(blocked) === 2) {
      shape = ALL_SIDES & ~blocked;
      rule = "blocked";
    }
    Object.assign(pop, { around: [up, right, down, left], known, linked, blocked, shape, rule });
    if (shape === UNKNOWN) continue;
    tiles[index] = shape;
    settled++;
    settledBy[pop.pos] = pops.length - 1;
    pop.pushed = [];
    for (const offset of neighbourOffsets) {
      if (tiles[index + offset] === UNKNOWN) {
        push(index + offset, pops.length - 1);
        pop.pushed.push({ index: index + offset, pos: posOf(index + offset), size });
      }
    }
  }

  const final: number[] = [];
  const adds: Add[] = [];
  let total = 0;
  for (let row = 0; row < R; row++) {
    for (let col = 0; col < cols; col++) {
      const tile = tiles[(row + 1) * stride + col + 1]!;
      final.push(tile);
      const base = BASE_TIME[tile];
      if (!base) continue;
      total += base * (1 + row + 1000 * col);
      adds.push({ pos: row * cols + col, base, factor: 1 + row + 1000 * col, total });
    }
  }
  return {
    kind: "reference",
    board,
    rows: R,
    cols,
    stride,
    initial,
    pops,
    entries,
    settledBy,
    final,
    adds,
    total,
    counts: { pushes, pops: pops.length, stale, looks, settled, maxSize },
  };
}

// --- dispatch ----------------------------------------------------------------------

export type Day9Model = ArnauModel | ReferenceModel;

/** The model of the file shown for `variant`. There is no main file: anything but "reference" is Arnau's, the first one listed. */
export function solve(text: string, variant: string): Day9Model {
  return variant === "reference" ? reference(text) : arnau(text);
}

export const answerOf = (m: Day9Model) => (m.kind === "arnau" ? m.printTime : m.total);

/** Sides drawn for each board position once the file is done (0: no trace). */
export function finalSides(m: Day9Model): number[] {
  if (m.kind === "reference") return m.final.map((t) => (t === OBSTRUCTION ? 0 : t));
  return m.final.map((v) => (v === undefined || v <= 0 ? 0 : sidesOfArnau(v)));
}

/** Sides of every tile as read (0: no trace). */
export function initialSides(board: Board): number[] {
  return board.chars.map((ch) => {
    const t = TILE_OF_CHAR[ch.charCodeAt(0)] ?? OBSTRUCTION;
    return t === OBSTRUCTION ? 0 : t;
  });
}
