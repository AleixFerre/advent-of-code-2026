/**
 * Random day 5 inputs shaped like the real one: one line of 6 to 11 distinct (the real one has 9)
 * buttons separated by single spaces, no trailing newline. Every operand is
 * one digit, as in the real list: 1 to 3 appends `[A]`, 1 or 2 multiplies
 * `[*A]` and a divide `[/A]` (A from 2 to 9), 1 to 3 replacements `[A->B]`
 * (A ≠ B), and always `[oct]` and `[bksp]`, all shuffled.
 */
import { defineGenerator } from "../../domain/input";

export const SHAPE = {
  appends: { min: 1, max: 3 },
  multiplies: { min: 1, max: 2 },
  divides: { min: 1, max: 1 },
  replacements: { min: 1, max: 3 },
  /** Multiply and divide operands. */
  factor: { min: 2, max: 9 },
} as const;

export default defineGenerator((rng) => {
  const distinct = (count: number, make: () => string) => {
    const out = new Set<string>();
    while (out.size < count) out.add(make());
    return [...out];
  };
  const digit = (min = 0) => rng.int(min, 9);
  const factor = () => rng.int(SHAPE.factor.min, SHAPE.factor.max);
  const count = (range: { min: number; max: number }) => rng.int(range.min, range.max);

  const buttons = [
    ...distinct(count(SHAPE.appends), () => `[${digit(1)}]`),
    ...distinct(count(SHAPE.multiplies), () => `[*${factor()}]`),
    ...distinct(count(SHAPE.divides), () => `[/${factor()}]`),
    ...distinct(count(SHAPE.replacements), () => {
      const from = digit();
      let to = digit();
      while (to === from) to = digit();
      return `[${from}->${to}]`;
    }),
    "[oct]",
    "[bksp]",
  ];
  return rng.shuffle(buttons).join(" ");
});
