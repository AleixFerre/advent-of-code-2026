/**
 * The `HashMap` emulation against what Java really does. Expected values were
 * reasoned out by hand where noted, and the rest recorded from Joel's methods
 * (and the same `groupingBy`) run on OpenJDK 21.
 */
import { describe, expect, test } from "bun:test";
import { randomInput } from "../../domain/input";
import generator from "./generator";
import { groupingByKeyOrder, javaStringHash } from "./java-hash-map";
import { parseNumbers, solve } from "./model";

// The real input is personal and not in the repository: only checked where it is.
const real = Bun.file(new URL("../../../../day-1/input.txt", import.meta.url));
const hasRealInput = await real.exists();

describe("String.hashCode", () => {
  test("matches Java, overflow included", () => {
    // "Aa" = 65·31 + 97 = 2112 = 66·31 + 66 = "BB".
    expect(javaStringHash("Aa")).toBe(2112);
    expect(javaStringHash("BB")).toBe(2112);
    // '7'·31² + '4'·31 + '6' = 55·961 + 52·31 + 54.
    expect(javaStringHash("746")).toBe(54521);
    expect(javaStringHash("")).toBe(0);
    // Wraps around 32 bits, as Java's `int` does.
    expect(javaStringHash("polygenelubricants")).toBe(-2147483648);
  });
});

describe("groupingBy's HashMap order", () => {
  test("a new key goes to the head of its bin (computeIfAbsent)", () => {
    // Same hash, same bin: "BB" is linked in front of "Aa".
    expect(groupingByKeyOrder(["Aa", "BB", "Aa"])).toEqual(["BB", "Aa"]);
  });

  test("the table doubles at the start of the call after the 13th key, splitting bins in order", () => {
    // One-letter keys hash to their char code. In 16 bins "a" (97) and "q"
    // (113) share bin 1, "q" in front; "b".."l" fill bins 2..12.
    const keys = ["a", "q", ..."bcdefghijkl"];
    expect(groupingByKeyOrder(keys)).toEqual(["q", "a", ..."bcdefghijkl"]);
    // 13 keys > 12 = 16 · 0.75: the next call, even for a key already there,
    // first doubles to 32 bins, where "q" (113 & 16) moves to bin 17.
    expect(groupingByKeyOrder([...keys, "a"])).toEqual(["a", ..."bcdefghijkl", "q"]);
  });

  test("a crowded bin doubles small tables and becomes a red-black tree in big ones", () => {
    // 16 keys made of "Aa"/"BB" blocks all share one hash: the 8th and 9th
    // double the table (16 → 64 bins), the 10th treeifies the bin, and the
    // rest are linked after their tree parent, the root kept at the head.
    const keys = Array.from({ length: 16 }, (_, i) =>
      [0, 1, 2, 3].map((block) => (((15 - i) >> block) & 1 ? "BB" : "Aa")).join(""),
    );
    expect(keys.slice(0, 3)).toEqual(["BBBBBBBB", "AaBBBBBB", "BBAaBBBB"]);
    expect(groupingByKeyOrder(keys)).toEqual([
      "BBAaAaBB", "AaBBBBAa", "BBBBBBAa", "AaAaAaBB", "AaAaAaAa", "AaAaBBAa", "AaBBAaBB", "AaBBAaAa",
      "BBBBAaBB", "AaAaBBBB", "BBAaBBBB", "BBBBAaAa", "BBAaBBAa", "AaBBBBBB", "BBAaAaAa", "BBBBBBBB",
    ]);
  });
});

describe("Joel's replay picks what his Java returns", () => {
  const picks = (numbers: number[], part: 1 | 2, variant?: string) => {
    const model = solve(numbers, part, variant);
    return model.picked.map((b) => model.buckets[b]!.value);
  };

  // Random inputs always tie on the counts picked (7, 6, 6 and 1, 1, 2).
  // "s0x" also grows tree bins on the way.
  const JAVA: Record<string, [number[], number[]]> = {
    s0x: [[610, 581, 114], [637, 165, 160]],
    s1x: [[764, 690, 693], [975, 140, 857]],
    s2x: [[141, 580, 583], [711, 395, 617]],
  };
  for (const [seed, [part1, part2]] of Object.entries(JAVA)) {
    test(`seed "${seed}"`, () => {
      const numbers = parseNumbers(randomInput(generator, seed).text);
      expect(picks(numbers, 1, "joel")).toEqual(part1);
      expect(picks(numbers, 2, "joel")).toEqual(part2);
    });
  }

  test("the sample (no ties at the ends): same as the TypeScript solutions", async () => {
    const numbers = parseNumbers(await Bun.file(new URL("./sample.txt", import.meta.url)).text());
    for (const variant of ["joel", undefined]) {
      expect(picks(numbers, 1, variant)).toEqual([7, 3, 12]);
      expect(picks(numbers, 2, variant)).toEqual([9, 5, 12]);
    }
  });

  test.skipIf(!hasRealInput)("the real input: Java breaks the ties its own way", async () => {
    const numbers = parseNumbers(await real.text());
    // Part 1: 409 and 898 tie at 6; part 2: 168 and 759 tie at 1.
    expect(picks(numbers, 1, "joel")).toEqual([746, 409, 898]);
    expect(picks(numbers, 2, "joel")).toEqual([759, 168, 789]);
    // Every other solution reads its `Map` in first-seen order.
    expect(picks(numbers, 1)).not.toEqual([746, 409, 898]);
    expect(picks(numbers, 2)).not.toEqual([759, 168, 789]);
  });
});
