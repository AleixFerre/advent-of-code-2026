import { describe, expect, test } from "bun:test";
import { formatTime, overallScore, rankPart, referenceOf, reviewedParts, standings, type SolutionReview } from "./review";

const solution = (correctness: number, readability: number, performance: number, idiomatic: number): SolutionReview => ({
  approach: "",
  scores: { correctness, readability, performance, idiomatic },
  pros: [],
  cons: [],
});

test("overallScore is the mean of the criteria, to one decimal", () => {
  expect(overallScore(solution(8, 5, 8, 4).scores)).toBe(6.3);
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
    const ranking = rankPart({ problem: "", solutions: { Aleix: solution(6, 7, 10, 7), Joel: solution(10, 7, 6, 7) } });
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
