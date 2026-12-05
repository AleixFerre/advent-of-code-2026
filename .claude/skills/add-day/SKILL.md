---
name: add-day
description: Add or redo an Advent of Code day in this repo end to end — get the teammates' code (ask for screenshots when it isn't in the repo), transcribe it, write the reference solution, run and benchmark every solution, review and score them, build the day's visualization that replays each solution exactly as its code works, and check that the rankings picked it all up. Use whenever a new day or part, or a teammate's solution, arrives, or when a day's reviews, benchmarks or visualization need redoing.
---

# Add a day

This app exists to **compare the team's proposals** for each puzzle. Each solution is shown with its own code, replayed as an animation that does exactly what *that* code does, reviewed on four criteria against the others and against a reference, and ranked. The rankings are computed from the reviews. Everything below serves one bar: on the same input, a viewer can see how each proposal differs from the others: its loops, order, checks, data structures, names, bugs and speed.

Work through the steps in order. Read [reference/visualizations.md](reference/visualizations.md) before step 9 and [reference/reviews.md](reference/reviews.md) before step 8.

## Who and where

- **Team** (`docs/src/domain/author.ts`, `TEAM`): Aleix (@AleixFerre, the repo owner), Arnau (@zooky12) and Joel (@Apolok99, who writes Java). A new member must be added to `TEAM` first.
- **Reference**: the solution you write. It is shown with the others and measured against, but never ranked.
- **Solutions** live in `day-N/dayN-P-author.ts` (or `.java`). N is the day without padding, P is the part (1 or 2), and the author is in lower case.
- **Site code** for the day lives in `docs/src/days/day-XX/` (XX padded to two digits): `meta.ts`, `review.ts`, `model.ts`, `visualization.ts`, `generator.ts`, `sample.txt`, tests and `og-capture.png`.
- **Real input**: `day-N/input.txt` is personal and gitignored. Never commit it, never let the site read it and never show its answer on the site. If it's missing, ask the user to save it there.

## 1. Gather what you need

Ask the user for anything below that you don't have. Don't guess any of it.

- **The puzzle statement**, both parts if both are out: the title, the rules and the example with its answers.
- **The real input** at `day-N/input.txt`.
- **Every teammate's code for every part.** Aleix's is usually already in the repo. Arnau's and Joel's normally come as **screenshots**: ask for one image per part, or more when the code is long. If an image is cropped, blurry or cut mid-line, ask again for that region rather than filling it in yourself.

## 2. Transcribe the screenshots

Copy the code **character for character**. Keep the indentation, blank lines, comments (Catalan or English), typos (`leterCount`, `rigth`), unused variables, hard-coded paths, odd formatting and **bugs**. The reviews and the replays are about the code as it was written, so never fix, tidy or "improve" it. If a character is unreadable, write down which line, then ask the user before you finish.

**The only allowed changes** make a TypeScript file runnable from the repo:

- **The wrapper:** `export async function <name>()`, named as below.
- **The input path:** `'day-N/input.txt'`.
- **The output:** `console.log` of the answer.
- **The credits line**, as the function's first statement:
  - `// Credits to Arnau @zooky12`
  - `// Credits to Joel @Apolok99 (ported from Java)` (in the TS port)
  - Aleix's files have no credits line.
  - Your own reference starts with `// Reference solution` (see `authorOf` in `author.ts`).

| file | function |
|---|---|
| `dayN-1-aleix.ts` / `dayN-2-aleix.ts` | `dayN` / `dayN_2` |
| `dayN-P-arnau.ts` | `dayN_alt` / `dayN_2_alt` |
| `dayN-P-joel.ts` | `dayN_alt2` / `dayN_2_alt2` |
| `dayN-P-reference.ts` | `dayN_reference` / `dayN_2_reference` |

**Java** (Joel): every Java solution gets a faithful TypeScript port.

- **The `.java` file:** save the screenshot verbatim as `dayN-P-joel.java`. This is the file the site shows and traces.
- **The `.ts` port:** write `dayN-P-joel.ts` beside it, with the credits line `// Credits to Joel @Apolok99 (ported from Java)`.
  - **Why it exists:** the runner can only run TypeScript, and the port lets his solution be compared in the same language as the others.
  - **Where the author comes from:** the site reads it from the port's credits line.

**Port faithfully: do the same things, the same way. Never optimize or degrade.**

- **Same algorithm and complexity:** a quadratic Java solution stays quadratic. Same loops with the same bounds, same order, same checks in the same short-circuit order, same early `break`/`continue`.
- **Same steps and copies:**
  - a `StringBuilder` edited and copied back with `toString()` becomes a char array that is `splice`d, then `join`ed back into the string;
  - `new char[rows][cols]` is allocated before its rows are replaced;
  - `new Point(...)` is allocated per pair.
- **Same data structures:**
  - `HashSet<Point>` becomes a small hash set that buckets by the ported `hashCode()` (`Objects.hash` → `31 * (31 * 1 + r) + c`) and tells entries apart with `equals`;
  - `List.indexOf` becomes `Array.indexOf`;
  - `groupingBy`/`HashMap` becomes `Map`, with a comment that ties iterate in first-seen order instead of hash order.
- **Same library behaviour:**
  - `Files.lines`/`readAllLines` split on `\r\n`, `\r` and `\n`, and `readAllLines` drops the empty line after a final line break;
  - `trim()`;
  - int division (`Math.trunc`);
  - `catch (IOException e)` versus everything else.
- **Same names, same comments** (typos and wrong comments included), **same printed text** ("Total distance traveled: …"). The bench compares the last number printed.
- **Only these may differ:**
  - the `export async function` wrapper;
  - the input path;
  - a method that returns a value instead of printing it (day 1 returns the three entries): the wrapper prints what the caller would compute, marked as the caller's.

  Anything Java does that TypeScript can't mirror gets a one-line comment where it happens.

`day-1/`, `day-2/` and `day-3/dayN-P-joel.ts` are worked examples. Confirm each port with `bench.ts`: its answer must equal the Java's on every input you try (JavaBench), and its time should keep the Java's shape.

Show the user the files you transcribed, and flag every spot you were unsure of.

## 3. Register them in the runner

In `index.ts`, import every function and add the day's row to `daysFunctions` in this order: `dayN, dayN_2, dayN_alt, dayN_2_alt, dayN_alt2, dayN_2_alt2, dayN_reference, dayN_2_reference`. Run it with `DAY=N bun run index.ts`.

## 4. Run everything and compare the answers

```sh
bun .claude/skills/add-day/scripts/bench.ts N --runs 3
```

The tool runs every TypeScript solution of the day on the real input and prints each answer. It flags answers that differ from the reference and Java ports that still need timing in Java.

- **Check against the statement:** confirm the answers on the puzzle's example too (`--input <file>`).
- **If an answer differs:** that is a correctness finding about that solution. Record it for the review, and never change the teammate's code.

## 5. Write the reference solution

Write `dayN-P-reference.ts`, one file per part, each standing on its own. It is the yardstick, so it must be the best solution here. Meet [the reference bar](reference/reviews.md#the-reference-solution), and make sure it is **the fastest** (step 6) and right on every edge case (step 7).

## 6. Benchmark

- **TypeScript:**

  ```sh
  bun .claude/skills/add-day/scripts/bench.ts N        # median of 20 runs after 3 warm-up, each on the real input
  ```

- **Java:**
  1. Copy `scripts/JavaBench.java` to the scratchpad. Never copy it into the repo.
  2. Paste Joel's methods into it unchanged. Only swap his hard-coded file path for `path`, and move `main`'s body into `run(path)` when the work happens in `main`.
  3. Run it:

     ```sh
     "/c/Program Files/Java/jdk-21/bin/java" <scratchpad>/JavaBench.java day-N/input.txt
     ```

     This JDK isn't on `PATH`; it times the code after a JIT warm-up.

Write each median down. It becomes the review's `timeMs`, rounded like the existing days (0.43, 1.8, 9.8, 67, 481).

## 7. Run the edge cases

Run every solution, with `bench.ts --input` or JavaBench, on:

- **The puzzle's example:** as given, with a trailing newline, and with CRLF line endings.
- **Generated inputs:** several seeds from the day's generator (step 9), checked against the reference.
- **The puzzle's corner cases:** a value or colour that's missing, an empty input, ties, the edges of a grid.
- **A scaled-up input** (10× or more, e.g. a 400×400 grid or 50,000 letters): this measures how each solution scales, which matters more to the performance score than a millisecond on the real input.

Note exactly what each solution does: right, wrong (with what answer), `NaN`, a crash or a hang. These results become the review's pros and cons.

## 8. Review and score

Write `docs/src/days/day-XX/review.ts`. Follow [reference/reviews.md](reference/reviews.md): the format, the rubric for each criterion, how to calibrate against the existing days, and how to write pros and cons.

## 9. Visualization

Build or update `meta.ts`, `sample.txt`, `generator.ts`, `model.ts` and `visualization.ts` with their tests. Every solution file gets a replay that follows **its own code exactly**. Follow [reference/visualizations.md](reference/visualizations.md), which includes the rules learned from past mistakes, and audit each variant against its file with the checklist there.

## 10. Rankings and site check

Nothing on the rankings is written by hand. All of it is computed from the `review.ts` files:

- **The standings:** the home page's "General ranking" card and the `/ranking/` page.
- **The place race**, **the strengths chart** and the **speed chart** (`timeMs`, with the reference shown as a tick).
- **The every-part matrix.**
- **The trophies on the code authors** and **the day preview on the home page**, which plays each part winner's solution.

So "updating the rankings" means:

- **Complete data:** every ranked solution has `scores` and `timeMs`, and the reference has `timeMs`.
- **The right language:** `language: "java"` is set for Java solutions.
- **A visual check:** open `/ranking/` and `/` with `scripts/shot.mjs` and confirm the new day appears and the order makes sense.

If you ever find a number written by hand on those pages, derive it from the reviews instead.

## 11. Finish

1. From `docs/`, run `bun test` and `npx astro check`. All tests must pass with 0 errors.
2. After any visualization change, run `bun run og:capture` (it builds the site and uses the installed Chrome or Edge) and keep the new `og-capture.png`.
3. Screenshot every variant of both parts, plus `/ranking/`, with `scripts/shot.mjs`. Check for no page errors, a code panel whose highlight follows the animation, and variables named as in each file.
4. Report to the user:
   - what you transcribed, and any spots you were unsure of;
   - each solution's answer, time and scores;
   - the bugs and weaknesses you found in each proposal. Never fix a teammate's code; report it.
5. Commit and push only when the user asks.

## Tools

| script | what it does |
|---|---|
| `scripts/bench.ts` | Runs and times every TypeScript solution of a day on the real input or `--input`. Reports the answer, median/min/max, the ratio to the reference and differing answers. |
| `scripts/JavaBench.java` | Harness for timing a Java solution after a JIT warm-up. Copy it to the scratchpad, paste the code in, and launch it with the JDK's single-file launcher. |
| `scripts/shot.mjs` | Screenshots a page of the running dev server after given waits (`--dark`, `--width`, `--height`, `--pick <option value>` to choose a stage option first) and reports page errors. |
