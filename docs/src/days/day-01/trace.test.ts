import { describe, expect, test } from "bun:test";
import type { Part } from "../../domain/day";
import { codeLines } from "./visualization";

/** Solution files by variant, as the solution repository names them. */
const FILES: Record<string, Record<Part, string>> = {
  "": { 1: "day1-1-aleix.ts", 2: "day1-2-aleix.ts" },
  arnau: { 1: "day1-1-arnau.ts", 2: "day1-2-arnau.ts" },
  // Joel's are shown (and traced) as his original Java.
  joel: { 1: "day1-1-joel.java", 2: "day1-2-joel.java" },
  reference: { 1: "day1-1-reference.ts", 2: "day1-2-reference.ts" },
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
