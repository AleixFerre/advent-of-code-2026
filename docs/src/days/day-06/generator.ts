/**
 * Random day 6 inputs shaped like the real one: a square grid of lights with
 * an odd side (37 to 41; the real one is 41), each light with a distinct ID
 * from 1 to 2,026, always including 1, 2, 3 and 2,026. Every wire is written
 * once, from one of its two ends picked at random; a light's wires make up one
 * line (`id-a,b,c`), so some lights start no line at all; the lines and the
 * IDs on each line are shuffled. No trailing newline.
 *
 * Part 2 puts lights 1, 2 and 3 at fixed coordinates (47,30), (29,59) and
 * (56,35), so the grid is laid out on those coordinates first: a random square
 * that holds all three, with 1, 2 and 3 on them and 2,026 anywhere else. The
 * input carries no orientation, only the wires, so any of the 8 rotations and
 * flips lines the anchors up again.
 */
import { defineGenerator } from "../../domain/input";
import type { Rng } from "../../domain/random";

export const SHAPE = {
  side: { min: 37, max: 41 },
  maxId: 2026,
  /** Part 2's anchors: light ID → coordinates x,y. */
  anchors: [
    [1, 47, 30],
    [2, 29, 59],
    [3, 56, 35],
  ],
  target: 2026,
} as const;

/** A grid of `side`×`side` lights as wire lines, laid out on part 2's anchor coordinates. */
export function gridInput(rng: Rng, side: number): string {
  const xs = SHAPE.anchors.map((a) => a[1]);
  const ys = SHAPE.anchors.map((a) => a[2]);
  // The square's top-left corner, so that it holds the three anchors.
  const ox = rng.int(Math.max(...xs) - side + 1, Math.min(...xs));
  const oy = rng.int(Math.max(...ys) - side + 1, Math.min(...ys));
  const ids: number[] = new Array(side * side).fill(0);
  for (const [id, x, y] of SHAPE.anchors) ids[(y - oy) * side + (x - ox)] = id;
  let target = rng.int(0, side * side - 1);
  while (ids[target] !== 0) target = rng.int(0, side * side - 1);
  ids[target] = SHAPE.target;

  // The other IDs: distinct, from 4 to 2,025.
  const pool = rng.shuffle(Array.from({ length: SHAPE.maxId - 4 }, (_, i) => i + 4));
  let next = 0;
  for (let i = 0; i < ids.length; i++) if (ids[i] === 0) ids[i] = pool[next++]!;

  // Each wire, written once from a random end.
  const lines = new Map<number, number[]>();
  const wire = (a: number, b: number) => {
    const [from, to] = rng.next() < 0.5 ? [a, b] : [b, a];
    const list = lines.get(from) ?? [];
    list.push(to);
    lines.set(from, list);
  };
  for (let r = 0; r < side; r++) {
    for (let c = 0; c < side; c++) {
      if (c + 1 < side) wire(ids[r * side + c]!, ids[r * side + c + 1]!);
      if (r + 1 < side) wire(ids[r * side + c]!, ids[(r + 1) * side + c]!);
    }
  }
  return rng
    .shuffle([...lines])
    .map(([id, to]) => `${id}-${rng.shuffle(to).join(",")}`)
    .join("\n");
}

export default defineGenerator((rng) => {
  const sides = [];
  for (let s = SHAPE.side.min; s <= SHAPE.side.max; s += 2) sides.push(s);
  return gridInput(rng, sides[rng.int(0, sides.length - 1)]!);
});
