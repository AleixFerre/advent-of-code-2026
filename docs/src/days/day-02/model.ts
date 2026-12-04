/**
 * Day 2 solution, kept step by step so the visualization can replay it.
 *
 * The six colours sit on a wheel (r o y g b v) and a needle starts on red.
 * Every move turns the needle clockwise to the move's colour; the distance is
 * the number of sectors it turns, and landing on the same colour again is a
 * full turn (6), never 0.
 *
 * - Part 1 walks the moves in input order and adds up the distances.
 * - Part 2 first counts each colour, then orders them greedily: all the reds,
 *   then the colour farthest away (distance 5, 4, ... from the current one),
 *   and so on (`indexAmount`). It never walks that order move by move: every
 *   move of a colour counts as a full turn (`amount × 6`), except the first
 *   one after a jump, which turns the jump instead (`+ d − 6`).
 * - Part 2's alternative (`day2-2-arnau.ts`) skips the ordering: going round
 *   that way, every move but one is a full turn and the needle ends on the
 *   first colour after red that appears, `1 + edgecase` sectors from red:
 *   `(n − 1) × 6 + 1 + edgecase`.
 * - Part 2's reference (`day2-2-reference.ts`) reads the program once, keeping
 *   the `lowest` colour after red, and prints `n × 6 − (6 − lowest)`: the same
 *   number, as every move a lap minus what the jumps fall short.
 * - Joel's part 2 (`day2-2-joel.java`) neither counts nor orders: it plays the
 *   robot move by move. From the current colour it asks the string for the
 *   same colour (ranking 1, a full turn), else the one 5 sectors on, then 4...
 *   (`charAtMaxDistanceAtRanking`), deletes the first one `indexOf` finds and
 *   moves there, until the string is empty.
 *
 * Mirrors `day-2/day2-1-aleix.ts`, `day-2/day2-2-aleix.ts`, `day-2/day2-2-arnau.ts`,
 * `day-2/day2-2-reference.ts` and `day-2/day2-2-joel.java`.
 */
import type { Part } from "../../domain/day";

export const COLORS = ["r", "o", "y", "g", "b", "v"] as const;
export const AMOUNT = COLORS.length;

const INDEX: Record<string, number> = Object.fromEntries(COLORS.map((c, i) => [c, i]));

/** The moves of an input as colour indices (0 red ... 5 violet); anything else is ignored. */
export function parseMoves(input: string): number[] {
  const moves: number[] = [];
  for (const char of input.trim()) {
    const color = INDEX[char];
    if (color !== undefined) moves.push(color);
  }
  return moves;
}

/** Sectors the needle turns clockwise from `from` to `to`: 1 to 6, the same colour is a full turn. */
export function distanceBetween(from: number, to: number): number {
  return ((to - from + AMOUNT - 1) % AMOUNT) + 1;
}

export interface Walk {
  moves: number[];
  /** For each move: the colour the needle was on before it. */
  from: number[];
  /** For each move: sectors turned, 1 to 6. */
  distance: number[];
  /** For each move: the sum once it is added. */
  sumAfter: number[];
  total: number;
  /** How many moves turned each distance; index `d - 1`. */
  perDistance: number[];
  /** For each move: how many earlier moves turned the same distance (its stack slot). */
  slotOf: number[];
}

export function walk(moves: number[]): Walk {
  const from: number[] = [];
  const distance: number[] = [];
  const sumAfter: number[] = [];
  const perDistance = new Array<number>(AMOUNT).fill(0);
  const slotOf: number[] = [];

  let current = 0;
  let sum = 0;
  for (const move of moves) {
    const d = distanceBetween(current, move);
    from.push(current);
    distance.push(d);
    slotOf.push(perDistance[d - 1]!);
    perDistance[d - 1]!++;
    current = move;
    sum += d;
    sumAfter.push(sum);
  }

  return { moves, from, distance, sumAfter, total: sum, perDistance, slotOf };
}

/** Part 2's histogram of the input: `frequencies`. */
export interface Count {
  /** For each colour: how many moves have it. */
  counts: number[];
  /** For each move: how many equal moves came before it (its stack slot). */
  slotOf: number[];
  /** For each colour: index of the move that added it to the map, or -1. */
  firstOf: number[];
}

/** One look of `findNextOptimum`: is the colour `distance` sectors away still in the map? */
export interface Probe {
  distance: number;
  possible: number;
  found: boolean;
}

/** One turn of part 2's `while` loop. */
export interface OrderStep {
  /** `currentPos`: the colour whose moves are pushed. */
  pos: number;
  /** `currentAmountHere`: how many moves it has. */
  amount: number;
  /** Moves of the colours pushed before it (where its block starts). */
  offset: number;
  /** What `findNextOptimum` looked at, in order (distance 5 down to the first hit). */
  probes: Probe[];
  /** `nextPos`: the colour picked next, or -1 when the map is empty. */
  next: number;
}

/** One turn of part 2's summing loop: `[index, amount]` of `indexAmount`. */
export interface Group {
  /** `index`: the colour. */
  pos: number;
  amount: number;
  /** `amount * totalColors`: every move of the colour as a full turn. */
  laps: number;
  /** `next[0]`: the next group's colour, or -1 for the last one. */
  next: number;
  /** Sectors the needle jumps to the next colour (1 to 5); 0 for the last group. */
  distance: number;
  /** `distance - totalColors`: the next colour's first move is the jump, not a full turn. */
  correction: number;
  sumBefore: number;
  /** The sum once the laps are added. */
  sumAfterLaps: number;
  /** The sum once the correction is added too. */
  sumAfter: number;
}

/** One turn of the alternative's loop: is colour `i` (o, y, ...) missing from the input? */
export interface EdgeProbe {
  i: number;
  /** `arrCount[i][1]`. */
  count: number;
  /** Missing: `edgecase = i`; otherwise the loop breaks. */
  empty: boolean;
}

/** Part 2's alternative solution, `day2-2-arnau.ts`. */
export interface Alt {
  /** `input.length`. */
  n: number;
  /** The loop over `arrCount`, from o until the first colour that appears. */
  probes: EdgeProbe[];
  edgecase: number;
}

/**
 * The reference's part 2, `day2-2-reference.ts`: one pass over the program
 * keeping `lowest`, the smallest colour after red (`LAP`, 6, while there is none).
 */
export interface LowestPass {
  /** `program.length`. */
  n: number;
  /** For each colour of the program: `lowest` once its `if` has run. */
  lowestAfter: number[];
  lowest: number;
}

/**
 * One look of Joel's `for (ranking ...)`:
 * `instructions.indexOf(charAtMaxDistanceAtRanking(current, ranking))`.
 */
export interface RankProbe {
  ranking: number;
  /** The colour asked for, `ranking − 1` sectors behind the current one (ranking 1 is the same colour). */
  color: number;
  /** `posBestInRanking`: where `indexOf` finds it in what is left of the string, or -1. */
  pos: number;
}

/** One turn of Joel's `while`: the probes until one hits, then the move and the deletion. */
export interface SimStep {
  /** `currentPosIdx` before the move. */
  from: number;
  /** Ranking 1, 2, ... up to the first hit, which is the last one. */
  probes: RankProbe[];
  /** `posBestInRanking` of the hit: the index deleted from the string. */
  pos: number;
  /** Where that character was in the input. */
  index: number;
  /** `nextPos`. */
  color: number;
  /** `distanceMoved`, 1 to 6 (6 for the same colour). */
  distance: number;
  /** `totalDistanceRobot` once it is added. */
  totalAfter: number;
  /** `instructions.length()` before the deletion. */
  length: number;
}

/** Joel's part 2, `day2-2-joel.java`: the robot played move by move on a shrinking string. */
export interface Simulation {
  steps: SimStep[];
  /** For each character of the input: the step that deletes it. */
  removedAt: number[];
}

export interface Day2Model {
  part: Part;
  /** The solution file replayed: undefined for the main one, otherwise its variant ("arnau", "joel", "reference"). */
  variant?: string;
  /** The input moves. */
  input: number[];
  /** Part 1 only: the input walked move by move. */
  walk?: Walk;
  /** Part 2 only: the frequencies of the input. */
  count?: Count;
  /** Part 2 only: how the colours get ordered. */
  order?: OrderStep[];
  /** Part 2 only: the summing loop over `indexAmount`. */
  groups?: Group[];
  /** Part 2's alternative only (it counts the input like part 2, then uses a formula). */
  alt?: Alt;
  /** Part 2's reference only: its pass for `lowest`. */
  lowest?: LowestPass;
  /** Joel's part 2 only: the move-by-move simulation. */
  sim?: Simulation;
  total: number;
}

function count(moves: number[]): Count {
  const counts = new Array<number>(AMOUNT).fill(0);
  const firstOf = new Array<number>(AMOUNT).fill(-1);
  const slotOf: number[] = [];
  moves.forEach((color, i) => {
    if (counts[color] === 0) firstOf[color] = i;
    slotOf.push(counts[color]!);
    counts[color]!++;
  });
  return { counts, slotOf, firstOf };
}

/** Part 2's ordering: push a colour and its amount, then jump to the farthest colour left. */
function order(counts: number[]): OrderStep[] {
  const left = new Set(counts.flatMap((c, color) => (c > 0 ? [color] : [])));
  const steps: OrderStep[] = [];
  let offset = 0;

  let pos = 0;
  while (pos !== -1) {
    // Like the solution: there is nothing to push if red never appears.
    if (!left.has(pos)) break;
    const amount = counts[pos]!;

    // `findNextOptimum`: the colour still in the map that is farthest away.
    const probes: Probe[] = [];
    let next = -1;
    for (let distance = AMOUNT - 1; distance > 0; distance--) {
      const possible = (pos + distance) % AMOUNT;
      const found = left.has(possible);
      probes.push({ distance, possible, found });
      if (found) {
        next = possible;
        break;
      }
    }

    left.delete(pos);
    steps.push({ pos, amount, offset, probes, next });
    offset += amount;
    pos = next;
  }

  return steps;
}

/** Part 2's sum: `amount × 6` per colour, plus `d − 6` for every jump to the next one. */
function sumGroups(steps: OrderStep[]): Group[] {
  let sum = 0;
  return steps.map(({ pos, amount, next }) => {
    const sumBefore = sum;
    const laps = amount * AMOUNT;
    sum += laps;
    const sumAfterLaps = sum;
    const distance = next === -1 ? 0 : (next - pos + AMOUNT) % AMOUNT;
    const correction = next === -1 ? 0 : distance - AMOUNT;
    sum += correction;
    return { pos, amount, laps, next, distance, correction, sumBefore, sumAfterLaps, sumAfter: sum };
  });
}

/** The alternative: count, then how many colours right after red never appear. */
function solveAlt(moves: number[], counts: number[]): Alt {
  const probes: EdgeProbe[] = [];
  let edgecase = 0;
  for (let i = 1; i < AMOUNT; i++) {
    const empty = counts[i] === 0;
    probes.push({ i, count: counts[i]!, empty });
    if (empty) edgecase = i;
    else break;
  }
  return { n: moves.length, probes, edgecase };
}

/** The reference: `lowest` starts at a full lap and keeps the smallest colour after red. */
function lowestPass(moves: number[]): LowestPass {
  let lowest: number = AMOUNT;
  const lowestAfter = moves.map((colour) => {
    if (colour !== 0 && colour < lowest) lowest = colour;
    return lowest;
  });
  return { n: moves.length, lowestAfter, lowest };
}

/**
 * Joel's simulation. `indexOf` on the shrinking string always finds the first
 * character of that colour still there, so each colour is a queue of its input
 * indices; the string index is the input index minus the characters deleted
 * before it (a Fenwick tree). That keeps it O(n log n) instead of rebuilding
 * the string every move like the Java does.
 */
function simulate(moves: number[]): Simulation {
  const n = moves.length;
  const queues: number[][] = COLORS.map(() => []);
  moves.forEach((color, i) => queues[color]!.push(i));
  const heads = new Array<number>(AMOUNT).fill(0);
  const tree = new Array<number>(n + 1).fill(0);
  /** Characters deleted among input indices `0 .. i − 1`. */
  const deletedBefore = (i: number) => {
    let sum = 0;
    for (let x = i; x > 0; x -= x & -x) sum += tree[x]!;
    return sum;
  };
  const markDeleted = (i: number) => {
    for (let x = i + 1; x <= n; x += x & -x) tree[x]!++;
  };

  const steps: SimStep[] = [];
  const removedAt = new Array<number>(n).fill(-1);
  let current = 0;
  let total = 0;
  for (let k = 0; k < n; k++) {
    const probes: RankProbe[] = [];
    for (let ranking = 1; ranking <= AMOUNT; ranking++) {
      // `charAtMaxDistanceAtRanking`: `(currentPosIdx − ranking + 6 + 1) % 6`.
      const color = (current - ranking + AMOUNT + 1) % AMOUNT;
      const queue = queues[color]!;
      const head = heads[color]!;
      const pos = head < queue.length ? queue[head]! - deletedBefore(queue[head]!) : -1;
      probes.push({ ranking, color, pos });
      if (pos !== -1) break;
    }
    const hit = probes.at(-1)!;
    const index = queues[hit.color]![heads[hit.color]!++]!;
    const distance = (hit.color - current + AMOUNT) % AMOUNT || AMOUNT;
    total += distance;
    steps.push({ from: current, probes, pos: hit.pos, index, color: hit.color, distance, totalAfter: total, length: n - k });
    removedAt[index] = k;
    markDeleted(index);
    current = hit.color;
  }
  return { steps, removedAt };
}

/**
 * `variant` picks an alternative solution of the part: "arnau" is
 * `day2-2-arnau.ts`, "reference" `day2-2-reference.ts`, "joel" `day2-2-joel.java`.
 * All three answer the same: the reference's `lowest` colour after red is
 * Arnau's `1 + edgecase`, so `n × 6 − (6 − lowest)` is `(n − 1) × 6 + 1 + edgecase`,
 * and Joel's robot walks the greedy order itself.
 * (Part 1's alternatives walk the program the same way as the main one.)
 */
export function solve(moves: number[], part: Part, variant?: string): Day2Model {
  const named = variant ? { variant } : {};
  if (part === 1) {
    const w = walk(moves);
    return { part, ...named, input: moves, walk: w, total: w.total };
  }

  if (variant === "joel") {
    const sim = simulate(moves);
    return { part, ...named, input: moves, sim, total: sim.steps.at(-1)?.totalAfter ?? 0 };
  }
  if (variant === "reference") {
    const pass = lowestPass(moves);
    return { part, ...named, input: moves, lowest: pass, total: pass.n * AMOUNT - (AMOUNT - pass.lowest) };
  }
  const frequencies = count(moves);
  if (variant === "arnau") {
    const alt = solveAlt(moves, frequencies.counts);
    return { part, ...named, input: moves, count: frequencies, alt, total: (alt.n - 1) * AMOUNT + 1 + alt.edgecase };
  }
  const steps = order(frequencies.counts);
  const groups = sumGroups(steps);
  return { part, input: moves, count: frequencies, order: steps, groups, total: groups.at(-1)?.sumAfter ?? 0 };
}
