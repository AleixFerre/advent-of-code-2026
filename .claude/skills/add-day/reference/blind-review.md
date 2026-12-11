# Brief: the blind reviewer

Give this file to the review agent with the path of its blind folder (made by `scripts/blind.ts`) and the day's statement notes. The agent must not see who wrote what, so this brief never names anyone.

---

You are reviewing every solution to one Advent of Code day. The solutions are named by letter only (A, B, C, D…). One of them may be a reference solution and the rest are by different people, but you are not told which, and you must not try to find out. Grade each file only on what is in it.

## What you may open

- **The blind folder** you were given: `README.md` (the problem in brief, each solution's answer on each input and its measured times), `statement.md` when present, `inputs/`, `part1/`, `part2/` and `run.ts`.
- **The rubric**: `docs/src/domain/rubric.ts` in the repo. It is the only scoring rule.
- **Nothing else in the repo.** No `day-N/` folder, `docs/src/days/`, `index.ts`, git history or other reviews: they name the authors. If you need something that isn't in the blind folder, say so in your report instead of looking for it.

## How to run things

From the blind folder: `bun run.ts <part> <letter> <input file>`. A Java solution (`X.java`) runs through its faithful TypeScript port `X.port.ts`, which mirrors it step by step. **Judge the `.java` file**, never the port. The JDK is at `"/c/Program Files/Java/jdk-21/bin/java"` if you want to run the Java itself (single-file launcher; its input path is hard-coded, so copy the file and change only that path).

Write any extra inputs you build to your own scratch folder, never into `inputs/` and never into the repo.

## What you grade

For every letter of every part, all four criteria out of 10, each by its rule in `rubric.ts`. No letter gets a score it hasn't earned: every file is graded the same way.

- **Correctness.** Use the README's answers table, and run every solution on the corner cases **the statement allows** (the statement notes you were given list them). What the statement requires (one-digit operands, a fixed alphabet, a button that's always there) limits the inputs: an input that breaks a requirement can't happen, so never test it and never charge for it. Never test or mention what the rubric says doesn't count: trailing newlines, CRLF, blank lines, characters outside the puzzle's alphabet, empty input, file paths, print format.
- **Readability.** Names, steps, comments on the hard part, comments that are wrong. Doc comments and long names count only when they say something the code doesn't. Comment language never counts.
- **Idiomatic.** Start at 10 and take one point per **different** habit from the language's list in `rubric.ts` (TypeScript or Java). Each habit you charge is one con, so the count can be checked.
  - **Inferred types** means annotations on variables only. A function's declared return type never counts.
  - **Java files** are transcribed from screenshots without their import lines. Don't charge that.

- **Performance.** Arithmetic, not judgement. **The fastest letter is the base** (marked in the README's times table: the best time on the scaled-up input, ties going to the real input):
  1. The fastest letter always gets a **10**.
  2. Every other letter: take the README's ratio to the fastest letter (how many times slower) on the real input, and on the scaled-up input.
  3. Look each ratio up in `PERFORMANCE_STEPS`.
  4. The note is the lower of the two.

  `apply-blind.ts` recomputes it and rejects a mismatch. A con about a slow step names its cause and its time in ms, without naming another letter.

## Your time budget: about 6 minutes, 12 at most

Run `date +%s` when you start. The README already holds every letter's answers on every input, so most of correctness is reading that table.

- **Build only what the table doesn't cover:** one small input per corner case in the statement notes, plus a brute force when you need the right answer to one. Run every letter on each input in one command.
- **Don't re-time anything:** performance comes from the README's times.
- **At 12 minutes, write `review.json`** with what you have, and say in your report what you couldn't check.

## Fairness, before you answer

- **Same weakness, same cost:** if two solutions share a weakness, they lose the same points for it under the same criterion.
- **Every deduction has a source:** a case you ran, or a line of code. No con without a cost, and no cost without a con.
- **No points for looks:** a polished file earns nothing for polish. A 10 means nothing in the rubric was found against it.

## Writing pros and cons

- **Pros (2–4) and cons (0–5):** one short, concrete line each, with evidence where there is any: an input and its answer, a time in ms, or the exact construct (`if (!current) … else …` where `(get(x) ?? 0) + 1` says it in one line).
- **Each line stands on its own.** It will be shown under the author's name, so never mention another letter ("faster than B"). "Same … as part 1" is fine: a letter is the same author in both parts.
- **What breaks:** say when it breaks and give the simpler alternative when there is one.
- **No padding:** no generic praise.

## Your answer

Write `review.json` in the folder **above** the blind folder, then report briefly what you found. The file holds one entry per part and letter:

```json
{
  "1": {
    "A": {
      "approach": "What this code does, in its own terms (its helper and variable names), in order.",
      "scores": { "correctness": 10, "performance": 9, "readability": 8, "idiomatic": 9 },
      "pros": ["…"],
      "cons": ["…"]
    }
  },
  "2": { … }
}
```
