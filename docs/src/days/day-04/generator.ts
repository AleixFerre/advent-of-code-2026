/**
 * Random day 4 inputs shaped like the real one: 20,000 colours split into
 * lines of 2 to 8 (evenly spread, no trailing newline), about two in three
 * of them `?`, the other six colours equally likely.
 *
 * The real list is one barcode cut into lines (part 2 says so): a random
 * pattern of 1,500 to 2,100 colours repeated to the full length, with the
 * unreadable colours scattered over it. Each line's own answer (part 1) then
 * follows from that, as in the real one.
 */
import { defineGenerator } from "../../domain/input";

export const SHAPE = {
  length: 20_000,
  line: { min: 2, max: 8 },
  /** Share of the colours that are `?`. */
  unknown: 0.67,
  colors: "roygbv",
  period: { min: 1500, max: 2100 },
} as const;

export default defineGenerator((rng) => {
  const { length, line, unknown, colors, period } = SHAPE;
  const pattern = Array.from({ length: rng.int(period.min, period.max) }, () => colors[rng.int(0, colors.length - 1)]!);

  let barcode = "";
  for (let i = 0; i < length; i++) barcode += rng.next() < unknown ? "?" : pattern[i % pattern.length]!;

  const lines: string[] = [];
  for (let start = 0; start < length; ) {
    const left = length - start;
    let size = Math.min(rng.int(line.min, line.max), left);
    // Never leave a single colour for the last line.
    if (left - size === 1) size = size < line.max ? size + 1 : size - 1;
    lines.push(barcode.slice(start, start + size));
    start += size;
  }
  return lines.join("\n");
});
