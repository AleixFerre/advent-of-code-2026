# Reviews

A day's reviews live in `docs/src/days/day-XX/review.ts`. They feed the code panel's **Review** tab, every part's ranking, the trophies and every chart on the ranking page.

**The rubric is [`docs/src/domain/rubric.ts`](../../../../docs/src/domain/rubric.ts).** It is the single source: the site's Rubric page (`/rubric/`) shows it to the whole team, and every score must follow it. Read it before scoring. It says, for each criterion, the scale, what counts and what never counts. If a rule has to change, change it in `rubric.ts` (the page follows), tell the user, and rescore **every** day with it. Never score one day by a rule the others weren't scored by.

## Why this is strict

The first reviews rated the same member first and the same member last on every part. A re-check found the cause was the reviewer, not the code:

- deductions for inputs the puzzle never gives (a trailing newline, CRLF), which the Java standard library absorbs for free;
- a solution that never computed the answer still scored 9 on correctness;
- the same habit costing one member points and not another (copying the grid into char arrays, silently skipping bad input);
- performance notes that contradicted the measured times;
- doc comments and long names rewarded for being there;
- a calibration table that told every new day to match the old, biased scores.

The rules below exist so this can't happen again. Follow them **always**, on every day, every part and every member, including when only one solution changes.

That is also why the grading is **blind**:

- **The writer.** The agent that scores never knows who wrote which file, and the reference is one of the letters ([blind-review.md](blind-review.md)).
- **No free 10s.** The reference earns its scores like everyone else.
- **Your part.** You prepare the blind copy, check the review against the rubric, and send problems back. You never change a score yourself, because you know who wrote what.

## Format

```ts
import { defineReview } from "../../domain/review";

export default defineReview({
  1: {
    problem: "The puzzle in our own words, without the story: what the input is and what to compute.",
    scaledInput: "a 400×400 grid",
    solutions: {
      Aleix: {
        approach: "What this code does, step by step, naming its own helpers and variables.",
        scores: { correctness: 10, readability: 8, performance: 10, idiomatic: 7 },
        timeMs: 0.44,
        scaledMs: 1.8,
        pros: ["…"],
        cons: ["…"],
      },
      Arnau: { … },
      Joel: { language: "java", approach: "…", scores: { … }, timeMs: 0.44, scaledMs: 1.5, pros: [], cons: [] },
      Reference: { … , timeMs: 0.5, scaledMs: 2.1, cons: [] },
    },
  },
  2: { problem: "Same input, but now …", scaledInput: "…", solutions: { … } },
});
```

- **Keys** are the authors' first names as in `TEAM`, plus `Reference`.
- **`language: "java"`** marks a solution judged as Java. "Idiomatic" then means idiomatic Java.
- **`timeMs`** is the median on the **real input**: `scripts/bench.ts` for TypeScript, `scripts/JavaBench.java` (after a JIT warm-up) for Java. Always time the code its author wrote: Joel's `.java`, never its TypeScript port.
- **`scaledInput`** names the bigger input every solution is also timed on, and **`scaledMs`** is each solution's median on it (the reference's too). The Review tab shows both times.
- **The overall note** is the weighted mean **(4 × correctness + 3 × performance + 2 × readability + 1 × idiomatic) / 10**, to one decimal (`WEIGHTS` in `review.ts`). Ties on the note go to the better correctness, then performance, then readability, then idiomatic score.
- **The reference** is shown, but never ranked.
- **No code, no entry:** a member who sent no code for a part has no entry in it. `standings` counts that part as a 0 on every criterion for them (`NO_SUBMISSION`), so it pulls their average down. A part nobody on the team sent code for still counts once its statement is out: add it with its `problem` and `solutions: {}` (no reference, no times), and it is a 0 for everyone.
- **Crowns:** the part's fastest solution gets the performance crown (none if it's the reference), and a member whose score beats the reference's on correctness, readability or idiomatic code gets a crown for it. Computed by `crownsOver` and shown in the Review tab with every member's tally (`crownTally`).

## How to score, criterion by criterion

The blind reviewer scores each criterion on its own, by the rule in `rubric.ts`, never by feel and never to keep a ranking it expects. What follows is what it applies and what you check.

### Correctness

Run every solution (Java as Java) on the real input, the puzzle's examples, several generated seeds and the corner cases **the statement allows** (a missing colour or value, ties, grid edges, a puzzle-shaped input without some letter). Compare with the reference. Then read the scale off `rubric.ts`.

Don't run or report on what doesn't count: trailing newlines, CRLF, blank lines, characters outside the puzzle's alphabet, empty inputs, file paths. A pro for surviving those is as wrong as a con for failing them.

### Readability

Place the code on the scale by what a teammate reading it meets: names, steps, comments on the hard part, wrong comments. Doc comments and long names count only when they say something the code doesn't. Comment language and repeating part 1 in part 2's file never count.

### Performance: computed, never judged

The note is **arithmetic**, and **the fastest solution is the base**:

1. **The fastest** is the one solution with the best `scaledMs` of the part, ties going to the lower `timeMs` (only `timeMs` if nothing was timed at scale). Every solution competes, the reference included. **It always gets a 10 and a crown** (no crown when it's the reference: then no one gets the performance crown).
2. Every other solution is graded by how many **times slower** than that one solution it is:
   - ratio on the real input = `timeMs / the fastest's timeMs`;
   - ratio on the scaled-up input = `scaledMs / the fastest's scaledMs`.
3. note = `performanceNote(realRatio, scaledRatio)` from `rubric.ts`: the lower of the two steps, where up to 1.5× is still a 10 (without the crown) and each doubling past it costs a point.

`fastestTimes(part)` picks the base, `isFastest` marks it, and `performanceIn(part, solution)` does the rest. The reference is timed like everyone: if a teammate is faster, the reference loses the points.

`bun test` (`docs/src/domain/rubric.test.ts`) fails if any performance note, the reference's included, doesn't match its times. Never round a time to move a solution into another step: write the median you measured.

### Idiomatic

Start at 10 and take one point for each **different** habit from the language's list in `rubric.ts`. A habit repeated ten times costs one point. Something that is only slow is performance, not idiomatic. List each habit you charge in the cons, so the count can be checked.

- **Inferred types** means annotations on variables only. A function's declared return type documents it and never counts.
- **Java imports** are missing because the files are transcribed from screenshots. They never count.

## The fairness check (before saving)

Go through this list for every part, every time, on the blind reviewer's `review.json`. When something fails, send it back to the same agent with the rule it missed, and let it rescore.

- **Same habit, same cost:** if two solutions share a weakness (a copy of the grid, an unexplained formula, silent handling of bad input), they lose the same points for it, under the same criterion.
- **Same algorithm, same correctness and readability yardstick:** two solutions with the same loops differ only by what is actually different in their code.
- **Every number has a source:** each deduction points to a case you ran, a measured time or a line of code. No con without a cost, and no cost without a con.
- **No pattern by default:** look at who came first and last on each part of the day. If it's the same order as the previous days, re-read the two extremes' reviews looking for a rule applied to one and not the other. It's fine if the order holds, but only after that check.
- **No owner bias:** the repo owner's solutions get no benefit of the doubt.

## Writing `problem`, `approach`, pros and cons

- **`problem`:** one or two sentences in plain words, without the story. Part 2 says only what changes ("Same list, but now…").
- **`approach`:** what *this* code does, in its own terms (`cheatmap`, `charAtMaxDistanceAtRanking`, `Map.groupBy`), in the order it does it. It must describe the same algorithm the visualization replays.
- **Pros (2–4) and cons (1–5):** each is one short, concrete line about this code, with evidence where there is any:
  - **a number:** "1.7 ms, 3.3× the reference's 0.52 ms";
  - **a case you ran:** "Right on every program tested, including ones without red (oygbvvbo gives 43)";
  - **a precise construct:** "`if (!current) … else …` takes four lines where `(get(num) ?? 0) + 1` takes one".

  Say what breaks and when, plus the simpler alternative when there is one. Avoid generic praise ("clean code") and padding. Never write a pro or con about something the rubric says doesn't count.
- **Repeats in part 2:** a part 2 that repeats part 1's habits can say "Same … as part 1" instead of restating them.
- **Honesty both ways:**
  - give credit for real insight ("Real insight: once on a colour, every move is a full turn");
  - flag comments that are wrong ("the first check, labelled top-left, is the top-right").

## The reference solution

From day 6 on, it is written by a fresh agent from the statement alone ([blind-reference.md](blind-reference.md)), before anyone's code is transcribed, and it is never revised to beat a teammate's. Days 1–5 keep the references written before this rule.

- **The header:** `// Reference solution` as the first line, then `export async function dayN_reference()` (or `dayN_2_reference`). It reads `'day-N/input.txt'` and `console.log`s the answer. Each part goes in its own self-contained file.
- **What it aims for:** right on every allowed input, the best algorithm the agent can find, small named helpers and a block comment with the key insight.
- **Its review:** graded blind like any other letter. It gets 10s only when the blind reviewer finds nothing against it, and its performance is timed against the part's fastest solution like everyone's.
- **Crowns:** a teammate who beats it on correctness, readability or idiomatic code gets one, and so does a teammate whose solution is the part's fastest. The reference is fixed only when it is wrong on an input the statement allows.
