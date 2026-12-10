import { describe, expect, test } from "bun:test";
import { crownsOver, crownTally, fastestTimes, formatTime, isFastest, NO_SUBMISSION, performanceIn, overallScore, rankPart, referenceOf, reviewedParts, standings, type SolutionReview } from "./review";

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
    expect(rows.map((r) => [r.rank, r.author.name, r.average, r.wins, r.parts, r.missed])).toEqual([
      [1, "Joel", 7.5, 1, 2, 0],
      [2, "Aleix", 6, 1, 2, 0],
      [3, "Arnau", 0, 0, 2, 2],
    ]);
    expect(rows[0]!.criteria.correctness).toBe(7.5);
  });

  test("a member with no code for a reviewed part scores 0 on it, and it pulls their mean down", () => {
    const parts = reviewedParts([
      { number: 1, review: { 1: { problem: "", solutions: { Aleix: solution(8, 8, 8, 8), Arnau: solution(6, 6, 6, 6), Joel: solution(9, 9, 9, 9) } } } },
      { number: 2, review: { 1: { problem: "", solutions: { Aleix: solution(8, 8, 8, 8), Arnau: solution(6, 6, 6, 6) } } } },
    ]);
    const rows = standings(parts);
    expect(rows.map((r) => [r.rank, r.author.name, r.average, r.parts, r.missed])).toEqual([
      [1, "Aleix", 8, 2, 0],
      [2, "Arnau", 6, 2, 0],
      [3, "Joel", 4.5, 2, 1],
    ]);
    expect(rows[2]!.criteria).toEqual({ correctness: 4.5, performance: 4.5, readability: 4.5, idiomatic: 4.5 });
    expect(overallScore(NO_SUBMISSION)).toBe(0);
  });

  test("a part no one sent code for still counts: a 0 for every member", () => {
    const parts = reviewedParts([
      { number: 1, review: { 1: { problem: "", solutions: { Aleix: solution(8, 8, 8, 8), Arnau: solution(6, 6, 6, 6), Joel: solution(10, 10, 10, 10) } }, 2: { problem: "", solutions: {} } } },
    ]);
    const rows = standings(parts);
    expect(rows.map((r) => [r.rank, r.author.name, r.average, r.parts, r.missed, r.wins])).toEqual([
      [1, "Joel", 5, 2, 1, 1],
      [2, "Aleix", 4, 2, 1, 0],
      [3, "Arnau", 3, 2, 1, 0],
    ]);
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
    expect(rows.map((row) => row.author.name)).toEqual(["Arnau", "Aleix", "Joel"]);
  });
});

describe("performance against the part's fastest solution", () => {
  const timed = (timeMs: number, scaledMs?: number): SolutionReview => ({
    ...solution(10, 10, 10, 10),
    timeMs,
    ...(scaledMs === undefined ? {} : { scaledMs }),
  });
  const part = { problem: "", solutions: { Reference: timed(2, 20), Joel: timed(1, 10), Arnau: timed(4, 400) } };

  test("the base is one solution, whoever wrote it: the fastest on the scaled-up input", () => {
    expect(fastestTimes(part)).toEqual({ timeMs: 1, scaledMs: 10 });
    const split = { problem: "", solutions: { Aleix: timed(1, 12), Joel: timed(1.2, 10) } };
    expect(fastestTimes(split)).toEqual({ timeMs: 1.2, scaledMs: 10 });
    expect(isFastest(split, split.solutions.Joel)).toBe(true);
    expect(isFastest(split, split.solutions.Aleix)).toBe(false);
  });

  test("a tie on the scaled-up input goes to the real input", () => {
    const tie = { problem: "", solutions: { Aleix: timed(2, 10), Joel: timed(1, 10) } };
    expect(fastestTimes(tie)).toEqual({ timeMs: 1, scaledMs: 10 });
  });

  test("the real input alone when nothing was timed at scale", () => {
    const real = { problem: "", solutions: { Aleix: timed(2), Joel: timed(1) } };
    expect(fastestTimes(real)).toEqual({ timeMs: 1 });
  });

  test("the fastest gets a 10; the rest are graded by times slower, the reference included", () => {
    expect(performanceIn(part, part.solutions.Joel)).toBe(10);
    expect(performanceIn(part, part.solutions.Reference)).toBe(9);
    expect(performanceIn(part, part.solutions.Arnau)).toBe(5);
  });
});

describe("crowns", () => {
  const reference = solution(10, 8, 9, 9);
  const entry = (review: SolutionReview, fastest = false) => ({ review, fastest });

  test("one for each criterion scored above the reference, performance aside", () => {
    expect(crownsOver(entry(solution(10, 9, 7, 10)), reference)).toEqual(["readability", "idiomatic"]);
    expect(crownsOver(entry(solution(10, 7, 10, 6)), reference)).toEqual([]);
    expect(crownsOver(entry(reference), reference)).toEqual([]);
  });

  test("the performance crown goes to the part's fastest solution only", () => {
    expect(crownsOver(entry(solution(10, 8, 10, 9), true), reference)).toEqual(["performance"]);
    expect(crownsOver(entry(solution(10, 10, 10, 10), true), undefined)).toEqual(["performance"]);
  });

  test("none for a member when the reference is the fastest", () => {
    const timedAs = (timeMs: number, scaledMs: number) => ({ ...solution(10, 10, 10, 10), timeMs, scaledMs });
    const parts = reviewedParts([
      { number: 1, review: { 1: { problem: "", solutions: { Reference: timedAs(1, 10), Joel: timedAs(1.2, 11) } } } },
    ]);
    const [{ ranking, reference: ref }] = parts;
    expect(crownsOver(ranking[0]!, ref?.review)).toEqual([]);
  });

  test("only performance without a reference", () => {
    expect(crownsOver(entry(solution(10, 10, 10, 10)), undefined)).toEqual([]);
  });

  test("are counted per member and criterion over every part, in team order", () => {
    const parts = reviewedParts([
      {
        number: 1,
        review: {
          1: { problem: "", solutions: { Reference: reference, Joel: solution(10, 9, 9, 10), Aleix: solution(9, 7, 9, 9) } },
          2: { problem: "", solutions: { Reference: { ...reference, timeMs: 2 }, Joel: { ...solution(10, 9, 10, 9), timeMs: 1 } } },
        },
      },
    ]);
    expect(crownTally(parts).map(({ author, crowns, total }) => [author.name, crowns, total])).toEqual([
      ["Aleix", { correctness: 0, performance: 0, readability: 0, idiomatic: 0 }, 0],
      ["Joel", { correctness: 0, performance: 1, readability: 2, idiomatic: 1 }, 4],
    ]);
  });
});
