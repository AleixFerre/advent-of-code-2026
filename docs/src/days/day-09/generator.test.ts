import { describe, expect, test } from "bun:test";
import { randomInput } from "../../domain/input";
import { createRng, type Seed } from "../../domain/random";
import generator, { boardText, CHAR_OF_SIDES, damage, E, N, randomRepaired, S, SHAPE, unresolved, W } from "./generator";
import { arnau, arnauStack, CONNECTION_VALUES, finalSides, reference, solve, sidesOfArnau } from "./model";
import sample1 from "./sample.txt?raw";
import sample2 from "./sample-2.txt?raw";
import sample3 from "./sample-3.txt?raw";

const generate = (seed: Seed) => randomInput(generator, seed).text;
const SEEDS = ["a", "k3x9q", "zzzzz", "00000", "hello", "q1w2e", "day9", "loops"];
const SAMPLES: [string, string, number][] = [
  ["sample", sample1, 290521],
  ["sample-2", sample2, 50104],
  ["sample-3", sample3, 1853455],
];

// --- the solution files, minus the file reading, instrumented -----------------------------------

/* eslint-disable */
/** `day9-1-arnau.ts`; `calls` gets every `pos` `setCandidate` is called with, `sets` every `[pos, value]` it writes. */
function arnauFile(text: string, calls: number[], sets: [number, number][]): number {
  const file = String(text).trim();

  const length = (file.match(/\n/g) ?? "").length;
  const width = file.indexOf("\n") || 1;
  const input = file.replaceAll("\n", "");

  const Connections = {
    ".": 0b0000,
    "#": -1,
    F: 0b0110,
    "7": 0b0011,
    L: 0b1100,
    J: 0b1001,
    "|": 0b1010,
    "-": 0b0101,
  } as const;
  type Connection = (typeof Connections)[keyof typeof Connections];
  const Values = {
    0b0110: 5,
    0b0011: 7,
    0b1100: 11,
    0b1001: 13,
    0b1010: 2,
    0b0101: 3,
  } as const;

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
  const lookAround = (pos: number): [Connection, Connection, Connection, Connection] => {
    const x = Math.trunc(pos / width);
    const y = pos % width;
    const N = x === 0 ? -1 : mainboard[pos - width];
    const S = x === length ? -1 : mainboard[pos + width];
    const E = y === width - 1 ? -1 : mainboard[pos + 1];
    const W = y === 0 ? -1 : mainboard[pos - 1];
    return [N, E, S, W] as any;
  };
  const blockOrConnect = (tile: Connection, dir: number): number => {
    if (tile === -1) return -1;
    if (tile === 0) return 0;
    return (tile & (1 << (3 - dir))) === 0 ? -1 : 1;
  };
  const blocksAndConnects = (pos: number): [number, number, number, number] => {
    const neighbours = lookAround(pos);
    return [blockOrConnect(neighbours[0], 2), blockOrConnect(neighbours[1], 3), blockOrConnect(neighbours[2], 0), blockOrConnect(neighbours[3], 1)];
  };
  const candidateBinarization = (conns: [number, number, number, number]): Connection => {
    const limitTypeBlocked = conns.reduce((add, c) => (c === -1 ? add + 1 : add), 0) === 2;
    const bits = limitTypeBlocked
      ? (conns[3] === -1 ? 0 : 1) + (conns[2] === -1 ? 0 : 1) * 2 + (conns[1] === -1 ? 0 : 1) * 4 + (conns[0] === -1 ? 0 : 1) * 8
      : (conns[3] === 1 ? 1 : 0) + (conns[2] === 1 ? 1 : 0) * 2 + (conns[1] === 1 ? 1 : 0) * 4 + (conns[0] === 1 ? 1 : 0) * 8;
    if (Object.values(Connections).includes(bits as Connection)) {
      return bits as Connection;
    }
    return 0;
  };
  const isCandidate = (conns: [number, number, number, number]): boolean => {
    let c = 0;
    let b = 0;
    conns.forEach((conn) => {
      conn === 1 ? c++ : conn === 0 ? 0 : b++;
    });
    return c === 2 || b === 2;
  };
  const setCandidate = (pos: number) => {
    calls.push(pos);
    if (mainboard[pos] !== 0) return;
    const conns = blocksAndConnects(pos);
    if (!isCandidate(conns)) return;
    mainboard[pos] = candidateBinarization(conns);
    sets.push([pos, mainboard[pos]!]);
    findNeighbours(pos).forEach((neigbour) => {
      setCandidate(neigbour);
    });
  };
  const printTimeValue = (n: number, pos: number): number => {
    if (!(n in Values)) return 0;
    const x = Math.trunc(pos / width);
    const y = pos % width;
    return (1 + x + y * 1000) * Values[n as keyof typeof Values];
  };

  const mainboard = [...input].map((a) => Connections[a as keyof typeof Connections]) as Connection[];
  mainboard.forEach((_, i) => {
    setCandidate(i);
  });
  return mainboard.reduce((add, n, i) => add + printTimeValue(n, i), 0);
}

/** `day9-1-reference.ts`; `pops` gets every index popped, `sets` every `[index, shape]` written. */
function referenceFile(input: string, pops: number[], sets: [number, number][]): number {
  const UP = 1,
    RIGHT = 2,
    DOWN = 4,
    LEFT = 8;
  const ALL_SIDES = UP | RIGHT | DOWN | LEFT;
  const UNKNOWN = 0;
  const OBSTRUCTION = 16;
  const TILE_OF_CHAR = new Uint8Array(128).fill(OBSTRUCTION);
  TILE_OF_CHAR[".".charCodeAt(0)] = UNKNOWN;
  TILE_OF_CHAR["|".charCodeAt(0)] = UP | DOWN;
  TILE_OF_CHAR["-".charCodeAt(0)] = LEFT | RIGHT;
  TILE_OF_CHAR["F".charCodeAt(0)] = DOWN | RIGHT;
  TILE_OF_CHAR["7".charCodeAt(0)] = DOWN | LEFT;
  TILE_OF_CHAR["L".charCodeAt(0)] = UP | RIGHT;
  TILE_OF_CHAR["J".charCodeAt(0)] = UP | LEFT;
  const PRINT_TIME = new Uint8Array(OBSTRUCTION + 1);
  PRINT_TIME[UP | DOWN] = 2;
  PRINT_TIME[LEFT | RIGHT] = 3;
  PRINT_TIME[DOWN | RIGHT] = 5;
  PRINT_TIME[DOWN | LEFT] = 7;
  PRINT_TIME[UP | RIGHT] = 11;
  PRINT_TIME[UP | LEFT] = 13;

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
  const bitCount = (mask: number): number => (mask & 1) + ((mask >> 1) & 1) + ((mask >> 2) & 1) + ((mask >> 3) & 1);
  const deduceShape = (index: number): number => {
    const up = tiles[index - stride]!,
      right = tiles[index + 1]!,
      down = tiles[index + stride]!,
      left = tiles[index - 1]!;
    const known = (up ? UP : 0) | (right ? RIGHT : 0) | (down ? DOWN : 0) | (left ? LEFT : 0);
    const linked = (up & DOWN ? UP : 0) | (right & LEFT ? RIGHT : 0) | (down & UP ? DOWN : 0) | (left & RIGHT ? LEFT : 0);
    const blocked = known & ~linked;
    if (bitCount(linked) === 2) return linked;
    if (bitCount(blocked) === 2) return ALL_SIDES & ~blocked;
    return UNKNOWN;
  };
  const neighbourOffsets = [-stride, 1, stride, -1];
  const pending = new Int32Array(tiles.length * 5);
  let size = 0;
  for (let index = 0; index < tiles.length; index++) {
    if (tiles[index] === UNKNOWN) pending[size++] = index;
  }
  while (size > 0) {
    const index = pending[--size]!;
    pops.push(index);
    if (tiles[index] !== UNKNOWN) continue;
    const shape = deduceShape(index);
    if (shape === UNKNOWN) continue;
    tiles[index] = shape;
    sets.push([index, shape]);
    for (const offset of neighbourOffsets) {
      if (tiles[index + offset] === UNKNOWN) pending[size++] = index + offset;
    }
  }
  let total = 0;
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      total += PRINT_TIME[tiles[(row + 1) * stride + col + 1]!]! * (1 + row + 1000 * col);
    }
  }
  return total;
}
/* eslint-enable */

// --- the models against the files ------------------------------------------------------------------

function expectArnauMatches(text: string) {
  const calls: number[] = [];
  const sets: [number, number][] = [];
  const answer = arnauFile(text, calls, sets);
  const m = arnau(text);
  expect(m.printTime).toBe(answer);
  expect(m.calls.map((c) => c.pos)).toEqual(calls);
  expect(m.calls.filter((c) => c.bits !== undefined).map((c) => [c.pos, c.bits])).toEqual(sets);
  return { m, answer };
}

function expectReferenceMatches(text: string) {
  const pops: number[] = [];
  const sets: [number, number][] = [];
  const answer = referenceFile(text, pops, sets);
  const m = reference(text);
  expect(m.total).toBe(answer);
  expect(m.pops.map((p) => p.index)).toEqual(pops);
  expect(m.pops.filter((p) => p.pushed).map((p) => [p.index, p.shape])).toEqual(sets);
  return { m, answer };
}

describe("day 9 models replay the files", () => {
  for (const [name, text, expected] of SAMPLES) {
    test(`${name}: both give the puzzle's ${expected}, call by call and pop by pop`, () => {
      expect(expectArnauMatches(text).answer).toBe(expected);
      expect(expectReferenceMatches(text).answer).toBe(expected);
    });
  }

  for (const seed of SEEDS) {
    test(`random input ${seed}: same calls, pops and answers as the files`, () => {
      const text = generate(seed);
      const a = expectArnauMatches(text);
      const r = expectReferenceMatches(text);
      expect(a.answer).toBe(r.answer);
    });
  }

  test("dispatch: Arnau's for anything but the reference (there is no main file)", () => {
    expect(solve(sample1, "reference").kind).toBe("reference");
    expect(solve(sample1, "arnau").kind).toBe("arnau");
    expect(solve(sample1, "").kind).toBe("arnau");
  });
});

describe("day 9 Arnau's quirks, as his code has them", () => {
  test("Object.values(Connections) puts the key \"7\" first", () => {
    expect(CONNECTION_VALUES).toEqual([0b0011, 0, -1, 0b0110, 0b1100, 0b1001, 0b1010, 0b0101]);
  });

  test("every tile gets a forEach call, in reading order, at depth 0", () => {
    const m = arnau(sample3);
    expect(m.calls.filter((c) => c.parent < 0).map((c) => c.pos)).toEqual(Array.from({ length: 100 }, (_, i) => i));
    for (const c of m.calls) expect(arnauStack(m, m.calls.indexOf(c)).length).toBe(c.depth + 1);
  });

  test("a settled tile calls every neighbour findNeighbours gives, known or not, in its order", () => {
    for (const text of [sample1, sample3, generate("k3x9q")]) {
      const m = arnau(text);
      m.calls.forEach((c, k) => {
        if (!c.neighbours) return;
        const children = m.calls.filter((x) => x.parent === k).map((x) => x.pos);
        expect(children).toEqual(c.neighbours);
        const x = Math.trunc(c.pos / m.width);
        const y = c.pos % m.width;
        const expected = [x !== 0 ? c.pos - m.width : null, x !== m.length ? c.pos + 1 : null, c.pos + m.width, y !== 0 ? c.pos - 1 : null].filter((v) => v !== null);
        expect(c.neighbours).toEqual(expected as number[]);
      });
    }
  });

  test("calls past the end read undefined and return; the last row never calls its right neighbour", () => {
    const m = arnau(sample1);
    const n = m.board.rows * m.board.cols;
    const outside = m.calls.filter((c) => c.pos >= n);
    expect(outside.length).toBe(m.counts.outside);
    expect(outside.length).toBeGreaterThan(0);
    for (const c of outside) expect(c.value).toBeUndefined();
    for (const c of m.calls) {
      if (!c.neighbours || Math.trunc(c.pos / m.width) !== m.length) continue;
      expect(c.neighbours).not.toContain(c.pos + 1);
    }
  });

  test("from the last column, pos+1 is the next row's first tile", () => {
    const wraps = SEEDS.flatMap((seed) => {
      const m = arnau(generate(seed));
      return m.calls.filter((c) => c.parent >= 0 && c.pos - m.calls[c.parent]!.pos === 1 && c.pos % m.width === 0);
    });
    expect(wraps.length).toBeGreaterThan(0);
  });

  test("two blocked sides are checked before two linked ones", () => {
    const m = arnau(sample3);
    for (const c of m.calls) {
      if (c.bits === undefined) continue;
      expect(c.limitTypeBlocked).toBe(c.b === 2);
      const mask = c.limitTypeBlocked ? c.conns!.map((v) => (v === -1 ? 0 : 1)) : c.conns!.map((v) => (v === 1 ? 1 : 0));
      expect(c.bits).toBe(mask[0]! * 8 + mask[1]! * 4 + mask[2]! * 2 + mask[3]!);
    }
  });
});

describe("day 9 the reference's stack, as its code has it", () => {
  test("pushes every UNKNOWN tile in index order, then pops the last one first", () => {
    const m = reference(sample1);
    const damaged = m.board.chars.flatMap((ch, p) => (ch === "." ? [p] : []));
    expect(m.initial).toEqual(damaged);
    expect(m.pops[0]!.pos).toBe(damaged.at(-1)!);
  });

  test("a settled tile pushes only its UNKNOWN neighbours, up, right, down, left", () => {
    const m = reference(sample3);
    for (const p of m.pops) {
      if (!p.pushed) continue;
      for (const q of p.pushed) expect([-m.stride, 1, m.stride, -1]).toContain(q.index - p.index);
      const order = p.pushed.map((q) => [-m.stride, 1, m.stride, -1].indexOf(q.index - p.index));
      expect(order).toEqual([...order].sort((a, b) => a - b));
    }
  });

  test("every entry is popped once, and the pending stack's slots match", () => {
    const m = reference(generate("hello"));
    expect(m.entries.length).toBe(m.counts.pushes);
    expect(m.entries.every((e) => e.poppedAt >= 0 && e.poppedAt > e.pushedAt)).toBe(true);
    m.entries.forEach((e) => expect(m.pops[e.poppedAt]!.index).toBe(e.index));
  });
});

// --- the generator ----------------------------------------------------------------------------------

const VALID = /^[.#|\-FJL7]+$/;

describe("day 9 generator", () => {
  test("a square board of 8 to 20 tiles a side, no trailing newline", () => {
    for (const seed of SEEDS) {
      const text = generate(seed);
      const lines = text.split("\n");
      expect(text.endsWith("\n")).toBe(false);
      expect(lines.length).toBeGreaterThanOrEqual(SHAPE.side.min);
      expect(lines.length).toBeLessThanOrEqual(SHAPE.side.max);
      for (const line of lines) {
        expect(line.length).toBe(lines.length);
        expect(line).toMatch(VALID);
      }
    }
  });

  test("about 3% obstructions, mostly alone, and 70% of the traces damaged", () => {
    for (const seed of SEEDS) {
      const text = generate(seed).replaceAll("\n", "");
      const n = text.length;
      const obstructions = [...text].filter((c) => c === "#").length;
      const damaged = [...text].filter((c) => c === ".").length;
      expect(obstructions).toBeGreaterThanOrEqual(1);
      expect(Math.abs(obstructions - n * SHAPE.obstructions)).toBeLessThanOrEqual(1.5);
      expect(damaged).toBe(Math.round((n - obstructions) * SHAPE.damaged));
    }
  });

  test("the repaired board is closed loops: every link is mutual, none leaves the board or enters an obstruction", () => {
    const rng = createRng(42);
    for (let k = 0; k < 20; k++) {
      const { side, sides } = randomRepaired(rng);
      for (let p = 0; p < side * side; p++) {
        const s = sides[p]!;
        if (s === 0) continue;
        expect(CHAR_OF_SIDES[s]).toBeDefined();
        const r = Math.floor(p / side);
        const c = p % side;
        const at = (rr: number, cc: number) => (rr < 0 || cc < 0 || rr >= side || cc >= side ? 0 : sides[rr * side + cc]!);
        if (s & N) expect(at(r - 1, c) & S).toBe(S);
        if (s & S) expect(at(r + 1, c) & N).toBe(N);
        if (s & E) expect(at(r, c + 1) & W).toBe(W);
        if (s & W) expect(at(r, c - 1) & E).toBe(E);
      }
    }
  });

  test("like the real input, two in five traces run straight and the rule settles about 85% of the damage", () => {
    const rng = createRng(7);
    let straight = 0;
    let traces = 0;
    for (let k = 0; k < 12; k++) {
      const board = randomRepaired(rng);
      for (const s of board.sides) {
        if (s === 0) continue;
        traces++;
        if (s === (N | S) || s === (E | W)) straight++;
      }
      const damaged = damage(rng, board);
      expect(unresolved(board, damaged)).toBeLessThanOrEqual(Math.round(damaged.size * (1 - SHAPE.settled)) + 1);
    }
    expect(straight / traces).toBeGreaterThan(0.3);
    expect(straight / traces).toBeLessThan(0.5);
  });

  test("every tile both files settle gets its true shape", () => {
    const rng = createRng(9);
    for (let k = 0; k < 10; k++) {
      const board = randomRepaired(rng);
      const text = boardText(board, damage(rng, board));
      for (const m of [arnau(text), reference(text)]) {
        const sides = finalSides(m);
        sides.forEach((s, p) => {
          if (s !== 0) expect(s).toBe(board.sides[p]!);
        });
      }
      const a = arnau(text);
      a.final.forEach((v, p) => {
        if (v !== undefined && v > 0) expect(sidesOfArnau(v)).toBe(board.sides[p]!);
      });
    }
  });
});
