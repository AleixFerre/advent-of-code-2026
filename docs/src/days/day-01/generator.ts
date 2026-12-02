/**
 * Random day 1 inputs shaped like the real one: 2,001 numbers, 500 distinct
 * values between 101 and 996, shuffled. How often each value appears mirrors
 * the real input too: most values appear 3 to 5 times, and the ends of the
 * ranking are built on purpose, ties included (one 7 and two 6s on top, two
 * 1s and a 2 at the bottom), so the stable sort has something to show and
 * the three picked buckets are always well defined.
 */
import { defineGenerator } from "../../domain/input";

export const SHAPE = {
  total: 2001,
  distinct: 500,
  min: 101,
  max: 996,
  /** Counts of the most frequent values, highest first. */
  top: [7, 6, 6],
  /** Counts of the least frequent values, lowest first. */
  bottom: [1, 1, 2],
  /** Range of every other count. */
  bulk: { min: 3, max: 5 },
} as const;

export default defineGenerator((rng) => {
  const { total, distinct, min, max, top, bottom, bulk } = SHAPE;

  const values = rng.shuffle(Array.from({ length: max - min + 1 }, (_, i) => min + i)).slice(0, distinct);

  const fixed = top.length + bottom.length;
  const counts: number[] = [...top, ...bottom];
  for (let i = fixed; i < distinct; i++) counts.push(rng.int(bulk.min, bulk.max));

  // Nudge random bulk counts, within their range, until they add up to `total`.
  let missing = total - counts.reduce((sum, c) => sum + c, 0);
  while (missing !== 0) {
    const i = rng.int(fixed, distinct - 1);
    const count = counts[i]! + Math.sign(missing);
    if (count < bulk.min || count > bulk.max) continue;
    counts[i] = count;
    missing -= Math.sign(missing);
  }

  const numbers = values.flatMap((value, i) => Array<number>(counts[i]!).fill(value));
  return rng.shuffle(numbers).join("\n") + "\n";
});
