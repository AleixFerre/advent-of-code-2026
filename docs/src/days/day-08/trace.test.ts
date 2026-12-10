import { describe, expect, test } from "bun:test";
import { CODE } from "./visualization";

/** Solution files by `part:variant`, as the code panel shows them (Joel's Java, not its port). */
const FILES: Record<string, string> = {
  "1:": "day8-1-aleix.ts",
  "2:": "day8-2-aleix.ts",
  "1:arnau": "day8-1-arnau.ts",
  "2:arnau": "day8-2-arnau.ts",
  "1:joel": "day8-1-joel.java",
  "1:reference": "day8-1-reference.ts",
  "2:reference": "day8-2-reference.ts",
};

function texts(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (value && typeof value === "object") return Object.values(value).flatMap(texts);
  return [];
}

describe("day 8 code trace", () => {
  test("every file has its lines", () => {
    expect(Object.keys(CODE).sort()).toEqual(Object.keys(FILES).sort());
  });

  for (const [key, code] of Object.entries(CODE)) {
    test(`every traced line is in ${FILES[key]} exactly once`, async () => {
      const lines = (await Bun.file(new URL(`../../../../day-8/${FILES[key]}`, import.meta.url)).text()).split("\n");
      for (const text of new Set(texts(code))) {
        expect({ text, count: lines.filter((line) => line.includes(text)).length }).toEqual({ text, count: 1 });
      }
    });
  }
});
