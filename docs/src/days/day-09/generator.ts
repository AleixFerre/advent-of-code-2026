/**
 * Random day 9 inputs shaped like the real one, on a small board: a square of
 * 8 to 20 tiles a side (the real one is 140), about 3% obstructions (`#`),
 * mostly scattered one by one, and every other tile a trace. The traces make
 * up closed loops that cover the whole board but the obstructions: every
 * trace links exactly two of its neighbours, and they link back; two in five
 * run straight, as in the real one. Then 70% of the traces are damaged (`.`),
 * as in the real input (68% of all its tiles); the obstructions never are.
 * The real damage isn't uniform: the deduction settles 85% of it, so the
 * generator keeps a damage only while that still holds. No trailing newline.
 *
 * The loops come from a flow: on the board's checkerboard colouring, each
 * dark tile sends two links to light neighbours and each light tile takes
 * two, which is exactly "every tile links two neighbours". Then many random
 * flips (two parallel links across a 2×2 square swapped for the other two)
 * shuffle the loops without breaking that.
 */
import { defineGenerator } from "../../domain/input";
import type { Rng } from "../../domain/random";

export const SHAPE = {
  side: { min: 8, max: 20 },
  /** Share of the tiles that are obstructions (the real one: 2.9%). */
  obstructions: 0.03,
  /** Share of the traces that are damaged (the real one: 69.6% of the non-obstructions). */
  damaged: 0.7,
  /** Share of the damaged tiles the deduction settles (the real one: 85%). */
  settled: 0.85,
  /** How strongly the loops are pulled straight (see `shuffleLoops`): two in five traces are straight, as in the real one. */
  straightBias: 2.5,
} as const;

/** The four sides as bits, in the order up, right, down, left. */
export const N = 1;
export const E = 2;
export const S = 4;
export const W = 8;

/** A trace's character from the sides it links. */
export const CHAR_OF_SIDES: Readonly<Record<number, string>> = { [N | S]: "|", [E | W]: "-", [S | E]: "F", [S | W]: "7", [N | E]: "L", [N | W]: "J" };

/** A repaired board: each tile's linked sides (0 for an obstruction). */
export interface Repaired {
  side: number;
  sides: number[];
}

/**
 * Two links for every open tile, from a max flow from the dark tiles to the
 * light ones (capacity 2 at each tile, 1 per link), with the neighbours tried
 * in a random order. Undefined when the open tiles can't all be covered.
 */
function coverByFlow(rng: Rng, side: number, open: boolean[]): number[] | undefined {
  const n = side * side;
  const sides = new Array<number>(n).fill(0);
  const used = new Array<number>(n).fill(0);
  const steps: [number, number, number, number][] = [
    [-1, 0, N, S],
    [0, 1, E, W],
    [1, 0, S, N],
    [0, -1, W, E],
  ];
  const neighbours = (p: number) => {
    const r = Math.floor(p / side);
    const c = p % side;
    const out: [number, number, number][] = [];
    for (const [dr, dc, mine, theirs] of steps) {
      const rr = r + dr;
      const cc = c + dc;
      if (rr < 0 || cc < 0 || rr >= side || cc >= side || !open[rr * side + cc]) continue;
      out.push([rr * side + cc, mine, theirs]);
    }
    return rng.shuffle(out);
  };
  const dark: number[] = [];
  let lightCount = 0;
  for (let p = 0; p < n; p++) {
    if (!open[p]) continue;
    if ((Math.floor(p / side) + (p % side)) % 2 === 0) dark.push(p);
    else lightCount++;
  }
  if (dark.length !== lightCount) return undefined;
  const near = new Map<number, [number, number, number][]>();
  for (let p = 0; p < n; p++) if (open[p]) near.set(p, neighbours(p));

  const link = (a: number, b: number) => {
    const [, mine, theirs] = near.get(a)!.find(([x]) => x === b)!;
    sides[a]! ^= mine;
    sides[b]! ^= theirs;
  };
  // Augmenting paths: dark → light along an unused link, light → dark back along a used one.
  const augment = (from: number): boolean => {
    const prev = new Map<number, number>([[from, -1]]);
    const queue = [from];
    while (queue.length > 0) {
      const d = queue.shift()!;
      for (const [l, mine] of near.get(d)!) {
        if (sides[d]! & mine || prev.has(l)) continue;
        prev.set(l, d);
        if (used[l]! < 2) {
          // Flip every link on the path back to `from`: the unused ones on, the used ones off.
          let light = l;
          while (true) {
            const dd = prev.get(light)!;
            link(dd, light);
            if (dd === from) break;
            light = prev.get(dd)!;
            link(light, dd);
          }
          used[l]!++;
          return true;
        }
        for (const [d2, m2] of near.get(l)!) {
          if (!(sides[l]! & m2) || prev.has(d2)) continue;
          prev.set(d2, l);
          queue.push(d2);
        }
      }
    }
    return false;
  };
  for (const d of dark) {
    for (let k = 0; k < 2; k++) if (!augment(d)) return undefined;
  }
  return sides;
}

const isStraight = (sides: number) => sides === (N | S) || sides === (E | W);

/**
 * Random flips: across a 2×2 square of tiles, two parallel links become the
 * other two. A flip that makes `k` more straight tiles is taken with
 * probability `bias ** k` (capped at 1), so the loops run straight about as
 * often as the real ones (two in five traces) instead of zigzagging.
 */
function shuffleLoops(rng: Rng, side: number, sides: number[], times: number, bias: number) {
  for (let k = 0; k < times; k++) {
    const r = rng.int(0, side - 2);
    const c = rng.int(0, side - 2);
    const a = r * side + c;
    const b = a + 1;
    const d = a + side;
    const e = d + 1;
    const top = (sides[a]! & E) !== 0 && (sides[d]! & E) !== 0 && !(sides[a]! & S) && !(sides[b]! & S);
    const left = (sides[a]! & S) !== 0 && (sides[b]! & S) !== 0 && !(sides[a]! & E) && !(sides[d]! & E);
    if (!top && !left) continue;
    const next = top
      ? [(sides[a]! & ~E) | S, (sides[b]! & ~W) | S, (sides[d]! & ~E) | N, (sides[e]! & ~W) | N]
      : [(sides[a]! & ~S) | E, (sides[b]! & ~S) | W, (sides[d]! & ~N) | E, (sides[e]! & ~N) | W];
    const cells = [a, b, d, e];
    const gain = cells.reduce((g, p, i) => g + (isStraight(next[i]!) ? 1 : 0) - (isStraight(sides[p]!) ? 1 : 0), 0);
    if (gain < 0 && rng.next() >= bias ** gain) continue;
    if (gain > 0 && bias < 1 && rng.next() >= (1 / bias) ** gain) continue;
    cells.forEach((p, i) => (sides[p] = next[i]!));
  }
}

/** A board of loops covering every tile but the obstructions. */
export function randomRepaired(rng: Rng, side = rng.int(SHAPE.side.min, SHAPE.side.max)): Repaired {
  const n = side * side;
  // The dark tiles outnumber the light ones by `side % 2`: the obstructions must take that many more dark ones.
  let count = Math.max(1, Math.round(n * SHAPE.obstructions));
  if (count % 2 !== side % 2) count++;
  for (let attempt = 0; ; attempt++) {
    const open = new Array<boolean>(n).fill(true);
    let darkLeft = (count + (side % 2)) / 2;
    let lightLeft = count - darkLeft;
    let guard = 0;
    while ((darkLeft > 0 || lightLeft > 0) && guard++ < 100000) {
      const p = rng.int(0, n - 1);
      if (!open[p]) continue;
      const dark = (Math.floor(p / side) + (p % side)) % 2 === 0;
      if (dark ? darkLeft === 0 : lightLeft === 0) continue;
      // Mostly alone, like the real ones.
      const c = p % side;
      const touching = [p - side, p + side, c > 0 ? p - 1 : -1, c < side - 1 ? p + 1 : -1].some((q) => q >= 0 && q < n && !open[q]);
      if (touching && rng.next() < 0.95) continue;
      open[p] = false;
      if (dark) darkLeft--;
      else lightLeft--;
    }
    if (darkLeft > 0 || lightLeft > 0) continue;
    const sides = coverByFlow(rng, side, open);
    if (!sides) {
      if (attempt > 200) throw new Error("no loops fit");
      continue;
    }
    shuffleLoops(rng, side, sides, n * 60, SHAPE.straightBias);
    return { side, sides };
  }
}

/** The board as text: each tile's trace, `#` for an obstruction, `.` for the damaged ones. */
export function boardText(board: Repaired, damaged: ReadonlySet<number> = new Set()): string {
  const rows: string[] = [];
  for (let r = 0; r < board.side; r++) {
    let row = "";
    for (let c = 0; c < board.side; c++) {
      const p = r * board.side + c;
      const s = board.sides[p]!;
      row += s === 0 ? "#" : damaged.has(p) ? "." : CHAR_OF_SIDES[s]!;
    }
    rows.push(row);
  }
  return rows.join("\n");
}

/**
 * How many damaged tiles the local rule leaves unknown: a damaged tile becomes
 * the shape two linked or two blocked sides force, again and again.
 */
export function unresolved(board: Repaired, damaged: ReadonlySet<number>): number {
  const { side } = board;
  const tiles = board.sides.map((s, p) => (s === 0 ? -1 : damaged.has(p) ? 0 : s));
  const at = (r: number, c: number) => (r < 0 || c < 0 || r >= side || c >= side ? -1 : tiles[r * side + c]!);
  const steps: [number, number, number][] = [
    [-1, 0, S],
    [0, 1, W],
    [1, 0, N],
    [0, -1, E],
  ];
  const todo: number[] = [...damaged];
  while (todo.length > 0) {
    const p = todo.pop()!;
    if (tiles[p] !== 0) continue;
    const r = Math.floor(p / side);
    const c = p % side;
    let linked = 0;
    let blocked = 0;
    steps.forEach(([dr, dc, back], i) => {
      const t = at(r + dr, c + dc);
      if (t === 0) return;
      if (t > 0 && t & back) linked |= 1 << i;
      else blocked |= 1 << i;
    });
    const count = (m: number) => (m & 1) + ((m >> 1) & 1) + ((m >> 2) & 1) + ((m >> 3) & 1);
    const shape = count(linked) === 2 ? linked : count(blocked) === 2 ? 15 & ~blocked : 0;
    if (shape === 0) continue;
    tiles[p] = shape;
    for (const [dr, dc] of steps) if (at(r + dr, c + dc) === 0) todo.push((r + dr) * side + c + dc);
  }
  return tiles.filter((t) => t === 0).length;
}

/**
 * Which traces get damaged: `SHAPE.damaged` of them, tried in a random order.
 * Like the real input, where the rule settles 85% of the damaged tiles, a
 * damage is kept only while the rule still settles `SHAPE.settled` of them
 * (uniform damage would leave half unknown).
 */
export function damage(rng: Rng, board: Repaired): Set<number> {
  const traces = board.sides.flatMap((s, p) => (s === 0 ? [] : [p]));
  rng.shuffle(traces);
  const target = Math.round(traces.length * SHAPE.damaged);
  const allowed = Math.round(target * (1 - SHAPE.settled));
  const damaged = new Set<number>();
  for (const p of traces) {
    if (damaged.size >= target) break;
    damaged.add(p);
    if (unresolved(board, damaged) > allowed) damaged.delete(p);
  }
  // Too few could be damaged that way: the rest at random.
  for (const p of traces) {
    if (damaged.size >= target) break;
    damaged.add(p);
  }
  return damaged;
}

export function randomBoard(rng: Rng): { repaired: Repaired; text: string } {
  const repaired = randomRepaired(rng);
  return { repaired, text: boardText(repaired, damage(rng, repaired)) };
}

export default defineGenerator((rng) => randomBoard(rng).text);
