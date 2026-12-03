import { describe, expect, test } from "bun:test";
import type { Part } from "../../domain/day";
import { codeLines } from "./visualization";

/** Solution files by variant, as the solution repository names them. */
const FILES: Record<string, Record<Part, string>> = {
  "": { 1: "day1.ts", 2: "day1-2.ts" },
  alt: { 1: "day1-alt.ts", 2: "day1-2-alt.ts" },
  alt2: { 1: "day1-alt2.ts", 2: "day1-2-alt2.ts" },
};

describe("day 1 code trace", () => {
  for (const [variant, parts] of Object.entries(FILES)) {
    for (const part of [1, 2] as const) {
      test(`every traced line is in ${parts[part]}`, async () => {
        const lines = (await Bun.file(new URL(`../../../../day-1/${parts[part]}`, import.meta.url)).text()).split("\n");
        const code = codeLines(part, variant || undefined);
        for (const text of [code.start, code.first, code.again, code.sort, code.pick, code.multiply, code.print]) {
          expect(lines.some((line) => line.includes(text))).toBe(true);
        }
      });
    }
  }
});
