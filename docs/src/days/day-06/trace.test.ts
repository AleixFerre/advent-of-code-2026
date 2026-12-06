import { describe, expect, test } from "bun:test";
import { CODE } from "./visualization";

/** Solution files by `part:variant`, as the solution repository names them. */
const FILES: Record<string, string> = {
  "1:": "day6-1-aleix.ts",
  "2:": "day6-2-aleix.ts",
  "1:arnau": "day6-1-arnau.ts",
  "2:arnau": "day6-2-arnau.ts",
  "1:reference": "day6-1-reference.ts",
  "2:reference": "day6-2-reference.ts",
};

/** Every line text a file's code table holds, the nested ones included. */
function texts(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (value && typeof value === "object") return Object.values(value).flatMap(texts);
  return [];
}

describe("day 6 code trace", () => {
  test("every file has its lines", () => {
    expect(Object.keys(CODE).sort()).toEqual(Object.keys(FILES).sort());
  });

  for (const [key, code] of Object.entries(CODE)) {
    test(`every traced line is in ${FILES[key]} exactly once`, async () => {
      const lines = (await Bun.file(new URL(`../../../../day-6/${FILES[key]}`, import.meta.url)).text()).split("\n");
      for (const text of new Set(texts(code))) {
        expect({ text, count: lines.filter((line) => line.includes(text)).length }).toEqual({ text, count: 1 });
      }
    });
  }
});
