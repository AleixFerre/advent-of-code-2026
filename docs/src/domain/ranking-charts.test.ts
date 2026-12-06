import { describe, expect, test } from "bun:test";
import { TEAM } from "./author";
import { crownRace, decades, placeRace, referenceCriteria, timesSlower } from "./ranking-charts";
import { reviewedParts, type SolutionReview } from "./review";

const solution = (n: number, timeMs?: number): SolutionReview => ({
  approach: "",
  scores: { correctness: n, readability: n, performance: n, idiomatic: n },
  ...(timeMs !== undefined ? { timeMs } : {}),
  pros: [],
  cons: [],
});

const parts = reviewedParts([
  {
    number: 1,
    review: {
      1: { problem: "", solutions: { Aleix: solution(8), Arnau: solution(6), Joel: solution(7), Reference: solution(9) } },
      2: { problem: "", solutions: { Aleix: solution(5), Arnau: solution(5), Reference: solution(7) } },
    },
  },
]);

describe("placeRace", () => {
  test("each member's place and note, part after part, with a gap where they weren't reviewed", () => {
    const [aleix, arnau, joel] = placeRace(parts, TEAM);
    expect(aleix!.stops.map((s) => s && [s.rank, s.score])).toEqual([
      [1, 8],
      [1, 5],
    ]);
    expect(arnau!.stops.map((s) => s?.rank)).toEqual([3, 1]);
    expect(joel!.stops).toEqual([{ rank: 2, score: 7, spread: 0 }, undefined]);
  });

  test("members sharing a place are spread around it, in the given order", () => {
    const [aleix, arnau] = placeRace(parts, TEAM);
    expect([aleix!.stops[1]!.spread, arnau!.stops[1]!.spread]).toEqual([-0.5, 0.5]);
    expect(aleix!.stops[0]!.spread).toBe(0);
  });
});

test("decades covers the range with powers of ten", () => {
  expect(decades(0.22, 481)).toEqual([0.1, 1, 10, 100, 1000]);
  expect(decades(2, 3)).toEqual([1, 10]);
});

test("timesSlower keeps one decimal under 10×", () => {
  expect(timesSlower(0.43, 0.43)).toBe("1.0×");
  expect(timesSlower(0.99, 0.43)).toBe("2.3×");
  expect(timesSlower(481, 5.9)).toBe("82×");
});

test("referenceCriteria averages the reference's scores", () => {
  expect(referenceCriteria(parts)).toEqual({ correctness: 8, readability: 8, performance: 8, idiomatic: 8 });
  expect(referenceCriteria([])).toBeUndefined();
});

describe("crownRace", () => {
  const scored = (correctness: number, performance: number, readability: number, idiomatic: number, timeMs = 2): SolutionReview => ({
    approach: "",
    scores: { correctness, performance, readability, idiomatic },
    timeMs,
    pros: [],
    cons: [],
  });
  // Aleix is the fastest of part 1, the reference of part 2.
  const crowned = reviewedParts([
    {
      number: 1,
      review: {
        1: { problem: "", solutions: { Reference: scored(10, 9, 9, 9), Aleix: scored(10, 10, 10, 9, 1), Joel: scored(10, 9, 9, 9) } },
        2: { problem: "", solutions: { Reference: scored(10, 9, 9, 9, 1), Joel: scored(10, 9, 9, 10) } },
      },
    },
  ]);

  test("adds each part's crowns to the total so far, and keeps the total where a member wasn't reviewed", () => {
    const [aleix, arnau, joel] = crownRace(crowned, TEAM);
    expect(aleix!.stops.map((s) => [s.won, s.total])).toEqual([
      [["performance", "readability"], 2],
      [[], 2],
    ]);
    expect(arnau!.stops.map((s) => s.total)).toEqual([0, 0]);
    expect(joel!.stops.map((s) => [s.won, s.total])).toEqual([
      [[], 0],
      [["idiomatic"], 1],
    ]);
  });

  test("spreads members with the same total in the given order", () => {
    const [aleix, arnau, joel] = crownRace(crowned, TEAM);
    expect([aleix, arnau, joel].map((s) => s!.stops[0]!.spread)).toEqual([0, -0.5, 0.5]);
  });
});
