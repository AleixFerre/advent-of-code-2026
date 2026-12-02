/**
 * Random day 2 inputs: one line of colour letters (r o y g b v), each move
 * drawn at random. Every colour appears at least once, red included: part 2
 * starts its ordering on red, and the solution gives up if there is none.
 */
import { defineGenerator } from "../../domain/input";
import { AMOUNT, COLORS } from "./model";

export const SHAPE = {
  /** Moves in the input. */
  total: 2000,
} as const;

export default defineGenerator((rng) => {
  // One of each colour, the rest at random, then shuffled.
  const moves = Array.from({ length: SHAPE.total }, (_, i) => (i < AMOUNT ? i : rng.int(0, AMOUNT - 1)));
  return rng.shuffle(moves).map((color) => COLORS[color]).join("") + "\n";
});
