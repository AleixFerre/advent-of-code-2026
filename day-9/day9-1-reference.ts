// Reference solution
/**
 * Every trace links to exactly two of its four neighbours, and a link is mutual:
 * a tile connects towards a neighbour exactly when that neighbour connects back.
 * So a damaged tile is settled once two of its sides are known to link (the other
 * two can't) or two are known not to (the other two must): the board edge, an
 * obstruction, or a known trace that faces away all count as "not".
 *
 * Partial knowledge never settles a side on its own: a tile with one side open and
 * one side shut still has two choices, so only fully known tiles ever inform their
 * neighbours. That makes the deduction a plain flood: each time a tile is settled,
 * only its four neighbours can have learned something, so they go back on a work
 * stack. Every tile is looked at a handful of times, whatever order the cascade
 * runs in (up, left, or anywhere else), instead of rescanning the board until
 * nothing changes.
 */

// A trace is the bitmask of the sides it links to. UNKNOWN and OBSTRUCTION link to no
// side, so `tile & side` reads "links that way" for every kind of tile.
const UP = 1, RIGHT = 2, DOWN = 4, LEFT = 8;
const ALL_SIDES = UP | RIGHT | DOWN | LEFT;
const UNKNOWN = 0;
const OBSTRUCTION = 16;

/** What each input character holds, indexed by its char code. */
const TILE_OF_CHAR = new Uint8Array(128).fill(OBSTRUCTION);
TILE_OF_CHAR['.'.charCodeAt(0)] = UNKNOWN;
TILE_OF_CHAR['|'.charCodeAt(0)] = UP | DOWN;
TILE_OF_CHAR['-'.charCodeAt(0)] = LEFT | RIGHT;
TILE_OF_CHAR['F'.charCodeAt(0)] = DOWN | RIGHT;
TILE_OF_CHAR['7'.charCodeAt(0)] = DOWN | LEFT;
TILE_OF_CHAR['L'.charCodeAt(0)] = UP | RIGHT;
TILE_OF_CHAR['J'.charCodeAt(0)] = UP | LEFT;

/** Base print time in microseconds, indexed by a tile; 0 for anything that isn't a known trace. */
const PRINT_TIME = new Uint8Array(OBSTRUCTION + 1);
PRINT_TIME[UP | DOWN] = 2;
PRINT_TIME[LEFT | RIGHT] = 3;
PRINT_TIME[DOWN | RIGHT] = 5;
PRINT_TIME[DOWN | LEFT] = 7;
PRINT_TIME[UP | RIGHT] = 11;
PRINT_TIME[UP | LEFT] = 13;

/** The board, framed by a ring of obstructions so the edge needs no special case. */
interface Board {
  tiles: Uint8Array;
  rows: number;
  cols: number;
  stride: number;
}

function parseBoard(input: string): Board {
  const firstBreak = input.indexOf('\n');
  const cols = firstBreak === -1 ? input.length : firstBreak;
  const rows = (input.length + 1) / (cols + 1);
  const stride = cols + 2;
  const tiles = new Uint8Array((rows + 2) * stride).fill(OBSTRUCTION);
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      tiles[(row + 1) * stride + col + 1] = TILE_OF_CHAR[input.charCodeAt(row * (cols + 1) + col)];
    }
  }
  return { tiles, rows, cols, stride };
}

const bitCount = (mask: number): number => (mask & 1) + ((mask >> 1) & 1) + ((mask >> 2) & 1) + ((mask >> 3) & 1);

/** The shape a damaged tile must have given its neighbours, or UNKNOWN if it isn't settled yet. */
function deduceShape(tiles: Uint8Array, index: number, stride: number): number {
  const up = tiles[index - stride], right = tiles[index + 1], down = tiles[index + stride], left = tiles[index - 1];
  const known = (up ? UP : 0) | (right ? RIGHT : 0) | (down ? DOWN : 0) | (left ? LEFT : 0);
  const linked = (up & DOWN ? UP : 0) | (right & LEFT ? RIGHT : 0) | (down & UP ? DOWN : 0) | (left & RIGHT ? LEFT : 0);
  const blocked = known & ~linked;
  if (bitCount(linked) === 2) return linked;
  if (bitCount(blocked) === 2) return ALL_SIDES & ~blocked;
  return UNKNOWN;
}

function repairBoard({ tiles, stride }: Board): void {
  const neighbourOffsets = [-stride, 1, stride, -1];
  // A tile is pushed once at the start and at most once more per neighbour that settles.
  const pending = new Int32Array(tiles.length * 5);
  let size = 0;
  for (let index = 0; index < tiles.length; index++) {
    if (tiles[index] === UNKNOWN) pending[size++] = index;
  }

  while (size > 0) {
    const index = pending[--size];
    if (tiles[index] !== UNKNOWN) continue;
    const shape = deduceShape(tiles, index, stride);
    if (shape === UNKNOWN) continue;
    tiles[index] = shape;
    for (const offset of neighbourOffsets) {
      if (tiles[index + offset] === UNKNOWN) pending[size++] = index + offset;
    }
  }
}

/** Sum of each known trace's base time times its position factor (1 per row, 1000 per column). */
function totalPrintTime({ tiles, rows, cols, stride }: Board): number {
  let total = 0;
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      total += PRINT_TIME[tiles[(row + 1) * stride + col + 1]] * (1 + row + 1000 * col);
    }
  }
  return total;
}

export function solve(input: string): number {
  const board = parseBoard(input);
  repairBoard(board);
  return totalPrintTime(board);
}

export async function day9_reference() {
  const input = await Bun.file('day-9/input.txt').text();
  console.log(solve(input));
}
