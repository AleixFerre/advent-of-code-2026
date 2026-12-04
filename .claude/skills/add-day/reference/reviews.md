# Reviews

A day's reviews live in `docs/src/days/day-XX/review.ts`. They feed the code panel's **Review** tab, every part's ranking, the trophies and every chart on the ranking page. **Read the existing days' `review.ts` first:** a new review must be scored on the same scale and written in the same voice.

## Format

```ts
import { defineReview } from "../../domain/review";

export default defineReview({
  1: {
    problem: "The puzzle in our own words, without the story: what the input is and what to compute.",
    solutions: {
      Aleix: {
        approach: "What this code does, step by step, naming its own helpers and variables.",
        scores: { correctness: 9, readability: 8, performance: 9, idiomatic: 8 },
        timeMs: 0.43,
        pros: ["…"],
        cons: ["…"],
      },
      Arnau: { … },
      Joel: { language: "java", approach: "…", scores: { … }, timeMs: 0.99, pros: [], cons: [] },
      Reference: { … , cons: [] },
    },
  },
  2: { problem: "Same input, but now …", solutions: { … } },
});
```

- **Keys** are the authors' first names as in `TEAM`, plus `Reference`.
- **`language: "java"`** marks a solution judged as Java. "Idiomatic" then means idiomatic Java, and the speed chart labels it as such.
- **`timeMs`** is the median on the **real input**, from `scripts/bench.ts` or (for Java) `scripts/JavaBench.java` after a JIT warm-up. Round it like the existing days: 0.43, 1.8, 9.8, 67, 481.
- **The overall note** is the mean of the four scores, to one decimal. Ties on the note go to the better correctness, then performance, then readability, then idiomatic score.
- **The reference** is shown, but never ranked.

## Criteria (each out of 10)

Score each criterion on its own, and use the whole scale. Each one compares the solution with the others for the same part and with the reference.

### Correctness: does it give the right answer, and on what?

- **10:** right on the real input, the example and every edge case tried (trailing newline, CRLF, generated seeds, the puzzle's corner cases).
- **9:** right on everything realistic, but relies on an assumption that could break (strings as IDs, a missing guard) or crashes on input that can't happen.
- **7–8:** right on the real input, but wrong on one realistic variant: a trailing newline adds a value, or a missing colour gives 0.
- **6:** right on the real input only by luck of its shape: the example or a common variant gives a wrong answer or `NaN`.
- **≤ 5:** wrong on the real input, or on most variants.

Back each deduction with a concrete case you ran, e.g. "a trailing newline… answer 0 (checked on the example)".

### Readability: can a teammate follow it?

This covers names, structure and size of functions, comments that explain *why*, line length, consistent language in comments and dead code.

- **10:** small named helpers, with comments on the non-obvious step.
- **4–5:** single-letter names, deep nesting, compound conditions and no comments.

### Performance: algorithm first, then constant factors

Judge the **complexity** first, measured on the scaled-up input, and only then the time on the real input. A quadratic solution that is fast on the real input still loses points.

| ratio to the reference on the real input | usual score | examples |
|---|---|---|
| ≈ 1×, same complexity | 9–10 | most day 1 and 2 solutions |
| 1.5–2.5× (JVM start-up, extra copies) | 8–9 | Arnau D3P2 1.7× → 8, Joel D1 2.1–2.3× → 9 |
| ~4×, more work than needed | 7 | Aleix D3P1 4× → 7 |
| ~10×, or fine now but quadratic at scale | 6–7 | Joel D3P2 11× → 7, Joel D2P2 3× but quadratic → 6 |
| ~80× and no pruning | 3 | Aleix D3P2 481 ms vs 5.9 ms → 3 |

Quote the times in the cons ("481 ms on the real input (the reference takes 5.9 ms)…", "115 ms on 50,000 letters against 2–9 ms for the others").

### Idiomatic: is it good code *in its language*?

- **TypeScript:**
  - `const`/`let`, not `var`;
  - `string`, not `String`;
  - no needless `!` or `as`;
  - `??` and `Map` idioms;
  - `toSorted` only when a copy is needed;
  - no needless intermediate arrays;
  - inference instead of noisy annotations.
- **Java:**
  - streams and collectors where they fit;
  - records over hand-written `equals`/`hashCode` classes;
  - `.toList()` (Java 16+);
  - try-with-resources;
  - no boxing in hot loops;
  - narrow `catch` blocks.

## Calibration: the existing scores

| part | Aleix | Arnau | Joel | Reference |
|---|---|---|---|---|
| D1P1 | C9 R8 P9 I8 = 8.5 · 0.43 ms | C8 R5 P8 I4 = 6.3 · 0.41 | C9 R9 P9 I9 = 9 · 0.99 (Java) | 10 · 0.43 |
| D1P2 | C7 R8 P9 I8 = 8 · 0.43 | C6 R5 P8 I4 = 5.8 · 0.44 | C9 R9 P9 I9 = 9 · 0.9 | 10 · 0.42 |
| D2P1 | C9 R9 P9 I8 = 8.8 · 0.22 | C6 R5 P8 I4 = 5.8 · 0.28 | C10 R8 P10 I7 = 8.8 · 0.41 | 10 · 0.22 |
| D2P2 | C6 R7 P9 I7 = 7.3 · 0.26 | C7 R4 P10 I5 = 6.5 · 0.22 | C9 R7 P6 I6 = 7 · 0.67 | 10 · 0.22 |
| D3P1 | C10 R9 P7 I8 = 8.5 · 1.8 | C10 R6 P8 I5 = 7.3 · 0.67 | C10 R8 P9 I8 = 8.8 · 0.9 | 10 · 0.45 |
| D3P2 | C10 R8 P3 I8 = 7.3 · 481 | C10 R4 P8 I5 = 6.8 · 9.8 | C9 R9 P7 I7 = 8 · 67 | 10 · 5.9 |

If you score a new day differently from these, it must be because the code is different, not because the bar moved. If the bar really has to move, say so to the user and adjust the old days too.

## Writing `problem`, `approach`, pros and cons

- **`problem`:** one or two sentences in plain words, without the story. Part 2 says only what changes ("Same list, but now…").
- **`approach`:** what *this* code does, in its own terms (`cheatmap`, `charAtMaxDistanceAtRanking`, `Map.groupBy`), in the order it does it. It must describe the same algorithm the visualization replays.
- **Pros (2–4) and cons (2–5):** each is one short, concrete line about this code, with evidence where there is any:
  - **a number:** "1.8 ms, 4× the reference's 0.45 ms";
  - **a case you ran:** "Right on every random program tested, including ones without red";
  - **a precise construct:** "`?.[0]!` asks for undefined and then asserts it away: fewer than three IDs gives NaN silently".

  Say what breaks and when, plus the simpler alternative when there is one ("`(get(num) ?? 0) + 1` takes one line"). Avoid generic praise ("clean code") and padding.
- **Repeats in part 2:** a part 2 that repeats part 1's habits can say "Same … as part 1" instead of restating them.
- **Honesty both ways:**
  - give credit for real insight ("Real insight: once on a colour, every move is a full turn");
  - flag comments that are wrong ("the first check, labelled top-left, is the top-right").

## The reference solution

It sets the bar, so it should earn 10s on its own merits:

- **The header:** `// Reference solution` as the first line, then `export async function dayN_reference()` (or `dayN_2_reference`). It reads `'day-N/input.txt'` and `console.log`s the answer. Each part goes in its own self-contained file.
- **Robust parsing:**
  - `split(/\r?\n/)`, or tokens with `/\S+/g`;
  - blank lines, CRLF and a trailing newline can't change the answer;
  - unexpected characters throw an error that names them (`throw new Error(...)`), never a silent `NaN`.
- **The best algorithm you can find:** it should be the fastest solution on the real input and at scale. If a teammate's solution is faster, improve the reference until it isn't, or score it honestly.
- **Readable:** small named helpers with doc comments, and a block comment explaining the key insight. Plain idiomatic TypeScript: `const`, no `var`, no needless `!`.
- **Its own review:** all 10s with `cons: []` only when it earns them. Otherwise score it like any other solution.
