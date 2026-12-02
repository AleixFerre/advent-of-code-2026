/**
 * The full input a run can use. The real one is personal and its answer is a
 * spoiler, so the site never has it: it plays a random input with the same
 * shape instead, made by the day's generator from a seed.
 */
import { createRng, seedNumber, type Rng, type Seed } from "./random";

export interface FullInput {
  /** "Random input": how choice labels name it. */
  name: string;
  /** The input, with `\n` line endings. */
  text: string;
}

/**
 * Builds a random input shaped like the real one: same size, value ranges and
 * whatever structure the puzzle relies on (e.g. deliberate ties), but other
 * values, so its answer spoils nothing. Must only use `rng` for randomness.
 */
export type InputGenerator = (rng: Rng) => string;

export function defineGenerator(generator: InputGenerator): InputGenerator {
  return generator;
}

export function randomInput(generator: InputGenerator, seed: Seed): FullInput {
  return { name: "Random input", text: generator(createRng(seedNumber(seed))) };
}
