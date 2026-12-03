/**
 * Day 1 solution, kept step by step so the visualization can replay it:
 * count how often each number appears, sort the counts and multiply the
 * first three values (most frequent for part 1, least frequent for part 2).
 * Mirrors `day-1/day1-1-aleix.ts` and `day-1/day1-2-aleix.ts`.
 */
import type { Part } from "../../domain/day";

export interface Bucket {
  value: number;
  count: number;
}

export interface Day1Model {
  numbers: number[];
  /** One bucket per distinct number, in insertion order (like the `Map`). */
  buckets: Bucket[];
  /** For each number of the input: index of its bucket. */
  bucketOf: number[];
  /** For each number of the input: how many equal numbers came before it (its stack slot). */
  slotOf: number[];
  /** For each bucket: index of the number that created it. */
  firstOf: number[];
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

export function solve(numbers: number[], part: Part): Day1Model {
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

  const order = part === 1 ? -1 : 1;
  const sorted = buckets
    .map((_, i) => i)
    .sort((a, b) => order * (buckets[a]!.count - buckets[b]!.count));
  const rankOf: number[] = [];
  sorted.forEach((bucket, rank) => (rankOf[bucket] = rank));

  const picked = sorted.slice(0, 3);
  const product = picked.reduce((acc, i) => acc * buckets[i]!.value, 1);
  const maxCount = buckets.reduce((max, b) => Math.max(max, b.count), 0);

  return { numbers, buckets, bucketOf, slotOf, firstOf, sorted, rankOf, picked, product, maxCount };
}
