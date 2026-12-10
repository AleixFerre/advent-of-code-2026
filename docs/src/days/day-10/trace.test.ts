import { describe, expect, test } from "bun:test";
import { CODE } from "./visualization";

/** Solution files by `part:variant`, as the code panel shows them. Day 10 has no main (Aleix) file. */
const FILES: Record<string, string> = {
  "1:arnau": "day10-1-arnau.ts",
  "1:reference": "day10-1-reference.ts",
  "2:arnau": "day10-2-arnau.ts",
  "2:reference": "day10-2-reference.ts",
};

function texts(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (value && typeof value === "object") return Object.values(value).flatMap(texts);
  return [];
}

describe("day 10 code trace", () => {
  test("every file has its lines", () => {
    expect(Object.keys(CODE).sort()).toEqual(Object.keys(FILES).sort());
  });

  for (const [key, code] of Object.entries(CODE)) {
    test(`every traced line is in ${FILES[key]} exactly once`, async () => {
      const lines = (await Bun.file(new URL(`../../../../day-10/${FILES[key]}`, import.meta.url)).text()).replace(/\r\n/g, "\n").split("\n");
      for (const text of new Set(texts(code))) {
        expect({ text, count: lines.filter((line) => line.includes(text)).length }).toEqual({ text, count: 1 });
      }
    });
  }
});
