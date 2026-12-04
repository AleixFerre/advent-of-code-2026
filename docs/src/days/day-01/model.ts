/**
 * Day 1 solution, kept step by step so the visualization can replay it:
 * count how often each number appears, sort the counts and multiply the
 * first three values (most frequent for part 1, least frequent for part 2).
 * Mirrors `day-1/day1-1-aleix.ts` and `day-1/day1-2-aleix.ts`.
 *
 * Every solution sorts stably, so ties keep the order the sort reads the
 * buckets in. The TypeScript ones read a `Map`, in insertion order; Joel's
 * Java reads a `HashMap`, in hash-table order (see `java-hash-map.ts`), so
 * among tied counts it can pick other values, in another order (same product).
 */
import type { Part } from "../../domain/day";
import { groupingByKeyOrder } from "./java-hash-map";

export interface Bucket {
  value: number;
  count: number;
}

export interface Day1Model {
  numbers: number[];
  /** One bucket per distinct number, in insertion order (like the `Map`); also the grid order. */
  buckets: Bucket[];
  /** For each number of the input: index of its bucket. */
  bucketOf: number[];
  /** For each number of the input: how many equal numbers came before it (its stack slot). */
  slotOf: number[];
  /** For each bucket: index of the number that created it. */
  firstOf: number[];
  /** Bucket indices in the order the sort reads them: insertion order, or Joel's `HashMap` order. */
  entries: number[];
  /** Bucket indices after the stable sort by count. */
  sorted: number[];
  /** For each bucket: its position in `sorted`. */
  rankOf: number[];
  /** The three bucket indices that get multiplied. */
  picked: number[];
  product: number;
  maxCount: number;
}

export function parseNumbers(input: string): number[] {
  return input
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "")
    .map(Number)
    .filter(Number.isFinite);
}

/**
 * `variant` picks the solution file replayed: only "joel" (his Java) sorts
 * in another order; every other one reads its `Map` in insertion order.
 */
export function solve(numbers: number[], part: Part, variant?: string): Day1Model {
  const indexByValue = new Map<number, number>();
  const buckets: Bucket[] = [];
  const bucketOf: number[] = [];
  const slotOf: number[] = [];
  const firstOf: number[] = [];

  numbers.forEach((value, i) => {
    let index = indexByValue.get(value);
    if (index === undefined) {
      index = buckets.push({ value, count: 0 }) - 1;
      indexByValue.set(value, index);
      firstOf.push(i);
    }
    const bucket = buckets[index]!;
    bucketOf.push(index);
    slotOf.push(bucket.count);
    bucket.count++;
  });

  // Joel's `groupingBy` keys are the lines themselves, which (no padding,
  // no leading zeros in any input replayed) are the numbers written out:
  // `String(value)`. Lines that differ but parse to one number would be two
  // keys in Java and one bucket here; no input has them.
  const entries =
    variant === "joel"
      ? groupingByKeyOrder(numbers.map(String)).map((key) => indexByValue.get(Number(key))!)
      : buckets.map((_, i) => i);

  // `Array.prototype.sort` is stable, like Java's `sorted` (TimSort) on a sequential stream.
  const order = part === 1 ? -1 : 1;
  const sorted = [...entries].sort((a, b) => order * (buckets[a]!.count - buckets[b]!.count));
  const rankOf: number[] = [];
  sorted.forEach((bucket, rank) => (rankOf[bucket] = rank));

  const picked = sorted.slice(0, 3);
  const product = picked.reduce((acc, i) => acc * buckets[i]!.value, 1);
  const maxCount = buckets.reduce((max, b) => Math.max(max, b.count), 0);

  return { numbers, buckets, bucketOf, slotOf, firstOf, entries, sorted, rankOf, picked, product, maxCount };
}
