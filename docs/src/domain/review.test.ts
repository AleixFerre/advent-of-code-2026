import { describe, expect, test } from "bun:test";
import { crownsOver, crownTally, fastestTimes, formatTime, performanceIn, overallScore, rankPart, referenceOf, reviewedParts, standings, type SolutionReview } from "./review";

const solution = (correctness: number, readability: number, performance: number, idiomatic: number): SolutionReview => ({
  approach: "",
  scores: { correctness, readability, performance, idiomatic },
  pros: [],
  cons: [],
});

test("overallScore weighs correctness 4, performance 3, readability 2 and idiomatic 1, to one decimal", () => {
  expect(overallScore(solution(8, 5, 8, 4).scores)).toBe(7);
  expect(overallScore(solution(10, 0, 0, 0).scores)).toBe(4);
  expect(overallScore(solution(0, 0, 0, 10).scores)).toBe(1);
  expect(overallScore(solution(7, 9, 10, 8).scores)).toBe(8.4);
  expect(overallScore(solution(10, 10, 10, 10).scores)).toBe(10);
});

describe("rankPart", () => {
  test("best note first, with the author resolved from the team", () => {
    const ranking = rankPart({ problem: "", solutions: { Arnau: solution(6, 6, 6, 6), Joel: solution(9, 9, 9, 9) } });
    expect(ranking.map((r) => [r.rank, r.author.name, r.score])).toEqual([
      [1, "Joel", 9],
      [2, "Arnau", 6],
    ]);
    expect(ranking[0]!.author.login).toBe("Apolok99");
  });

  test("an equal note goes to the more correct solution", () => {
    // Both 7.5: 4·6 + 3·10 and 4·9 + 3·6 are both 54.
    const ranking = rankPart({ problem: "", solutions: { Aleix: solution(6, 7, 10, 7), Joel: solution(9, 7, 6, 7) } });
    expect(ranking.map((r) => [r.rank, r.author.name])).toEqual([
      [1, "Joel"],
      [2, "Aleix"],
    ]);
  });

  test("solutions equal on every criterion share a place", () => {
    const ranking = rankPart({
      problem: "",
      solutions: { Aleix: solution(8, 8, 8, 8), Arnau: solution(8, 8, 8, 8), Joel: solution(5, 5, 5, 5) },
    });
    expect(ranking.map((r) => r.rank)).toEqual([1, 1, 3]);
  });
});

describe("standings", () => {
  const days = [
    { number: 1, review: { 1: { problem: "", solutions: { Aleix: solution(8, 8, 8, 8), Joel: solution(6, 6, 6, 6) } } } },
    { number: 2, review: { 2: { problem: "", solutions: { Aleix: solution(4, 4, 4, 4), Joel: solution(9, 9, 9, 9) } } } },
    { number: 3 },
  ];

  test("reviewedParts lists only the parts with a review", () => {
    expect(reviewedParts(days).map(({ day, part }) => [day, part])).toEqual([
      [1, 1],
      [2, 2],
    ]);
  });

  test("averages every part, counts wins and ranks by average", () => {
    const rows = standings(reviewedParts(days));
    expect(rows.map((r) => [r.rank, r.author.name, r.average, r.wins, r.parts])).toEqual([
      [1, "Joel", 7.5, 1, 2],
      [2, "Aleix", 6, 1, 2],
    ]);
    expect(rows[0]!.criteria.correctness).toBe(7.5);
  });
});

test("formatTime", () => {
  expect(formatTime(0.531)).toBe("0.53 ms");
  expect(formatTime(10.1)).toBe("10 ms");
  expect(formatTime(491)).toBe("491 ms");
  expect(formatTime(36514)).toBe("36.5 s");
});

describe("the reference solution", () => {
  const part = { problem: "", solutions: { Reference: solution(10, 10, 10, 10), Arnau: solution(6, 6, 6, 6) } };

  test("is reviewed but never ranked: the team keeps its places", () => {
    expect(rankPart(part).map((r) => [r.rank, r.author.name])).toEqual([[1, "Arnau"]]);
    expect(referenceOf(part)?.author.name).toBe("Reference");
    expect(referenceOf(part)?.score).toBe(10);
  });

  test("stays out of the standings", () => {
    const rows = standings(reviewedParts([{ number: 1, review: { 1: part } }]));
    expect(rows.map((row) => row.author.name)).toEqual(["Arnau"]);
  });
});

describe("performance against the part's fastest solution", () => {
  const timed = (timeMs: number, scaledMs?: number): SolutionReview => ({
    ...solution(10, 10, 10, 10),
    timeMs,
    ...(scaledMs === undefined ? {} : { scaledMs }),
  });
  const part = { problem: "", solutions: { Reference: timed(2, 20), Joel: timed(1, 10), Arnau: timed(4, 400) } };

  test("the yardstick is the fastest time on each input, whoever ran it", () => {
    expect(fastestTimes(part)).toEqual({ timeMs: 1, scaledMs: 10 });
  });

  test("the reference gets no free 10: it is timed like everyone", () => {
    expect(performanceIn(part, part.solutions.Joel)).toBe(10);
    expect(performanceIn(part, part.solutions.Reference)).toBe(9);
    expect(performanceIn(part, part.solutions.Arnau)).toBe(5);
  });
});

describe("crowns", () => {
  const reference = solution(10, 8, 9, 9);

  test("one for each criterion scored above the reference, performance included", () => {
    expect(crownsOver(solution(10, 9, 7, 10), reference)).toEqual(["readability", "idiomatic"]);
    expect(crownsOver(solution(10, 7, 10, 6), reference)).toEqual(["performance"]);
    expect(crownsOver(reference, reference)).toEqual([]);
  });

  test("none without a reference", () => {
    expect(crownsOver(solution(10, 10, 10, 10), undefined)).toEqual([]);
  });

  test("are counted per member and criterion over every part, in team order", () => {
    const parts = reviewedParts([
      {
        number: 1,
        review: {
          1: { problem: "", solutions: { Reference: reference, Joel: solution(10, 9, 9, 10), Aleix: solution(9, 7, 9, 9) } },
          2: { problem: "", solutions: { Reference: reference, Joel: solution(10, 9, 10, 9) } },
        },
      },
    ]);
    expect(crownTally(parts).map(({ author, crowns, total }) => [author.name, crowns, total])).toEqual([
      ["Aleix", { correctness: 0, performance: 0, readability: 0, idiomatic: 0 }, 0],
      ["Joel", { correctness: 0, performance: 1, readability: 2, idiomatic: 1 }, 4],
    ]);
  });
});
