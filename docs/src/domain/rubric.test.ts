import { describe, expect, test } from "bun:test";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { REFERENCE } from "./author";
import { PARTS } from "./day";
import { performanceIn, type DayReview } from "./review";
import { performanceNote, performanceScore } from "./rubric";

test("performanceScore loses a point for each doubling past 1.5× the fastest", () => {
  expect(performanceScore(0.8)).toBe(10);
  expect(performanceScore(1.5)).toBe(10);
  expect(performanceScore(2)).toBe(9);
  expect(performanceScore(12)).toBe(7);
  expect(performanceScore(83)).toBe(4);
  expect(performanceScore(680)).toBe(1);
});

test("performanceNote takes the lower of the real and scaled-up notes", () => {
  expect(performanceNote(1.8, 45)).toBe(5);
  expect(performanceNote(3.3, 1)).toBe(8);
  expect(performanceNote(1)).toBe(10);
});

// Every review must follow the scale: the performance note comes from the measured times, not from judgement.
const daysDir = join(import.meta.dir, "../days");
const days = readdirSync(daysDir).filter((name) => /^day-\d\d$/.test(name));

describe.each(days)("%s's review follows the rubric", (day) => {
  test("each performance note, the reference's included, matches its times against the part's fastest", async () => {
    const review: DayReview = (await import(join(daysDir, day, "review.ts"))).default;
    for (const part of PARTS) {
      const partReview = review[part];
      // A part no one sent code for has nothing to time: it only counts as a 0 for everyone.
      if (!partReview || Object.keys(partReview.solutions).length === 0) continue;
      expect(partReview.solutions[REFERENCE.name]?.timeMs).toBeDefined();
      for (const [name, solution] of Object.entries(partReview.solutions)) {
        if (!solution) continue;
        const where = `${day} part ${part}, ${name}`;
        expect(solution.timeMs, where).toBeDefined();
        if (partReview.scaledInput) expect(solution.scaledMs, where).toBeDefined();
        expect(solution.scores.performance, where).toBe(performanceIn(partReview, solution)!);
      }
    }
  });
});
