/**
 * Random day 8 inputs shaped like the real one: three lines, a seed of 7 to 9
 * distinct lowercase letters (the real one has 8), a password start in the low
 * thousands and a password length of 8 to 20 (the real one sits in both
 * ranges). No trailing newline.
 */
import { defineGenerator } from "../../domain/input";
import type { Rng } from "../../domain/random";

export const SHAPE = {
  seed: { min: 7, max: 9 },
  start: { min: 1000, max: 2999 },
  length: { min: 8, max: 20 },
} as const;

const ALPHABET = "abcdefghijklmnopqrstuvwxyz";

export function puzzleInput(seed: string, start: number, length: number): string {
  return `Seed: ${seed}\nPassword start: ${start}\nPassword length: ${length}`;
}

export function randomPuzzle(rng: Rng): string {
  const size = rng.int(SHAPE.seed.min, SHAPE.seed.max);
  const seed = rng.shuffle([...ALPHABET]).slice(0, size).join("");
  const start = rng.int(SHAPE.start.min, SHAPE.start.max);
  const length = rng.int(SHAPE.length.min, SHAPE.length.max);
  return puzzleInput(seed, start, length);
}

export default defineGenerator(randomPuzzle);
