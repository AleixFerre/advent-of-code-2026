/**
 * Every input a visualization replays is shaped like the real puzzle input:
 * no newline at the end. The solutions split it on "\n" without trimming, so a
 * trailing newline would make some of them count an empty line (and the
 * replay, which can't, would show another answer than the code gives).
 */
import { describe, expect, test } from "bun:test";
import { Glob } from "bun";
import { normalizeInput } from "./day";
import { randomInput } from "./input";

const daysDir = new URL("../days/", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");

describe("inputs have no trailing newline", () => {
  test("sample files", async () => {
    const files = [...new Glob("day-*/sample*.txt").scanSync(daysDir)];
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      const text = await Bun.file(`${daysDir}${file}`).text();
      expect({ file, end: text.endsWith("\n") }).toEqual({ file, end: false });
    }
  });

  test("generated inputs", async () => {
    const files = [...new Glob("day-*/generator.ts").scanSync(daysDir)];
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      const generator = (await import(`${daysDir}${file}`)).default;
      for (const seed of ["a1b2c", "zz9y8"]) {
        expect({ file, end: randomInput(generator, seed).text.endsWith("\n") }).toEqual({ file, end: false });
      }
    }
  });

  test("uploaded inputs lose theirs, and CRLF line endings", () => {
    expect(normalizeInput("1\r\n2\r\n")).toBe("1\n2");
    expect(normalizeInput("abc\n\n")).toBe("abc");
    expect(normalizeInput("abc")).toBe("abc");
  });
});
