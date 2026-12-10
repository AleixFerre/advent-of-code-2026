import { describe, expect, test } from "bun:test";
import { CODE } from "./visualization";

/** Solution files by variant, as the solution repository names them. */
const FILES: Record<string, string> = {
  "": "day7-1-aleix.ts",
  arnau: "day7-1-arnau.ts",
  reference: "day7-1-reference.ts",
};

describe("day 7 code trace", () => {
  test("every file has its lines", () => {
    expect(Object.keys(CODE).sort()).toEqual(Object.keys(FILES).sort());
  });

  for (const [key, code] of Object.entries(CODE)) {
    test(`every traced line is in ${FILES[key]} exactly once`, async () => {
      const lines = (await Bun.file(new URL(`../../../../day-7/${FILES[key]}`, import.meta.url)).text()).split("\n");
      for (const text of new Set(Object.values(code))) {
        expect({ text, count: lines.filter((line) => line.includes(text)).length }).toEqual({ text, count: 1 });
      }
    });
  }
});
