---
name: add-day
description: Add or redo an Advent of Code day in this repo end to end — get the teammates' code (ask for screenshots when it isn't in the repo), transcribe it, write the reference solution, run and benchmark every solution, review and score them, build the day's visualization that replays each solution exactly as its code works, and check that the rankings picked it all up. Use whenever a new day or part, or a teammate's solution, arrives, or when a day's reviews, benchmarks or visualization need redoing.
---

# Add a day

This app exists to **compare the team's proposals** for each puzzle. Each solution is shown with its own code, replayed as an animation that does exactly what *that* code does, reviewed on four criteria against the others and against a reference, and ranked.

Two things are **blind**, always:

- **The reference** is written by a fresh agent from the statement alone, before it can see anyone's code.
- **The review** is done by another fresh agent that sees every file under a letter, the reference's included.

The note weighs the criteria **4 × correctness + 3 × performance + 2 × readability + 1 × idiomatic** (`WEIGHTS` in `review.ts`). The part's **fastest solution** is the base of every performance note: it always gets a 10 and, if a member wrote it, a **crown**. A member who beats the reference on any other criterion gets a crown for it too. The rankings are computed from the reviews. Everything below serves one bar: on the same input, a viewer can see how each proposal differs from the others: its loops, order, checks, data structures, names, bugs and speed.

Read:

- [reference/reviews.md](reference/reviews.md) before step 5;
- the agents' briefs:
  - [reference/blind-reference.md](reference/blind-reference.md);
  - [reference/blind-review.md](reference/blind-review.md);
  - [reference/transcription-check.md](reference/transcription-check.md);
  - [reference/visualizations.md](reference/visualizations.md), which the visualization agent follows.

## The plan: what runs in parallel

The steps below are numbered by what each one needs, not by when it starts. Don't run them one after another. Start each one as soon as what it needs is ready:

```
statement + input ─┬─► reference agent (5) ──────────────────────────────┐
                   ├─► dev server, in the background (1)                  │
                   └─► transcribe (2) ‖ cross-check agents (2)            │
                          └─► register (3) ─┬─► visualization agent (9) ──┼─ generator.ts ─┐
                                            ├─► TS bench ‖ Java bench (4, 6)              │
                                            │                     reference + benches ────┴─► blind copy (7) ─► review agent (8) ─► apply ─► check-day (10)
                                            └─ when the reference lands: SendMessage the visualization agent
everything of every day done ─► finish once (11): astro check, og:capture, report
```

- **Several days at once:** run one pipeline per day, side by side. Never make a day wait for another day's phase: day 7's review starts when day 7 is ready.
- **Agent count:** about 4 agents per day (reference, cross-check, visualization, review), and at most about 10 running at once. Past that, queue the next day's agents.
- **Keep the main session lean.** It coordinates every day at once, so don't pull screenshots, full test logs or whole agent transcripts into it:
  - agents check their own work and report in about 10 lines;
  - open a screenshot yourself only when a report flags a problem.

**Time budgets.** Each brief holds its budget and stopping rule; these are the past runs' times trimmed of polishing. If an agent is past its hard limit with no report, SendMessage it to stop and report what it has.

| task | target | hard limit |
|---|---|---|
| blind reference | 8 min | 15 min |
| cross-check transcription | 2 min | 5 min |
| visualization, per day | 15 min | 25 min |
| blind review | 6 min | 12 min |
| one `bench.ts` call | 10 s per solution (`--budget`, the default) | — |
| re-review after your check (step 8.3) | one round | then ask the user |

**Scoring always follows the rubric in `docs/src/domain/rubric.ts`** (shown to the team at `/rubric/`): the same rules for every member and every language, only inputs the puzzle can give, Java judged and timed as Java, performance computed from measured times, and the fairness check in [reference/reviews.md](reference/reviews.md#the-fairness-check-before-saving) before any review is saved. This holds every time a review is written or touched, however small the change.

## Who and where

- **Team** (`docs/src/domain/author.ts`, `TEAM`): Aleix (@AleixFerre, the repo owner), Arnau (@zooky12) and Joel (@Apolok99, who writes Java). A new member must be added to `TEAM` first.
- **Reference**: the solution you write. It is shown with the others and measured against, but never ranked.
- **No code, no review**: only members who sent code for a part are reviewed and ranked on it. Every part whose statement is out counts, even one no member sent code for: give it a `review.ts` entry with its `problem` and `solutions: {}`. Every member without code for it scores 0 on every criterion there (`NO_SUBMISSION` in `review.ts`), and that 0 counts in their ranking average. Never add a review entry for a member who sent nothing.
- **Solutions** live in `day-N/dayN-P-author.ts` (or `.java`). N is the day without padding, P is the part (1 or 2), and the author is in lower case.
- **Site code** for the day lives in `docs/src/days/day-XX/` (XX padded to two digits): `meta.ts`, `review.ts`, `model.ts`, `visualization.ts`, `generator.ts`, `sample.txt`, tests and `og-capture.png`.
- **Real input**: `day-N/input.txt` is personal and gitignored. Never commit it, never let the site read it and never show its answer on the site. If it's missing, ask the user to save it there.

## 1. Gather what you need

Ask the user for anything below that you don't have. Don't guess any of it.

- **The puzzle statement**, both parts if both are out: the title, the rules and the example with its answers.
- **The real input** at `day-N/input.txt`.
- **Save the statement** to the scratchpad as `statement.md`: both blind agents read it from there. Then **start step 5 right away**, before you transcribe anything.
- **Start the dev server** in the background (`cd docs && bun run dev`, with `run_in_background`), once for the whole run. Note its URL for the visualization agents.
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

**Cross-check every transcription.** As soon as the screenshots arrive, spawn one Sonnet agent per screenshot set with [reference/transcription-check.md](reference/transcription-check.md). It transcribes the same images without seeing yours, while you transcribe.

- **Diff the two copies.** Only the allowed changes above may differ.
- **Any other difference:** settle it from the image, or ask the user.
- **Before step 4:** no solution is benched, reviewed or replayed until its diff is clean.

Show the user the files you transcribed, and flag every spot you were unsure of, either yours or the cross-check's.

## 3. Register them in the runner

In `index.ts`, import every function and add the day's row to `daysFunctions` in this order: `dayN, dayN_2, dayN_alt, dayN_2_alt, dayN_alt2, dayN_2_alt2, dayN_reference, dayN_2_reference`. Run it with `DAY=N bun run index.ts`.

**Then spawn the day's visualization agent** (step 9) right away. Don't wait for the reference or the review.

## 4. Run everything and compare the answers

```sh
bun .claude/skills/add-day/scripts/bench.ts N --runs 3
```

The tool runs every TypeScript solution of the day on the real input and prints each answer. It flags answers that differ from the reference and Java ports that still need timing in Java. Each solution gets at most 10 s (`--budget`): a slow one is timed on fewer runs, and the row says so.

- **Check against the statement:** confirm the answers on the puzzle's example too (`--input <file>`).
- **If an answer differs:** that is a correctness finding about that solution. Record it for the review, and never change the teammate's code.

## 5. The blind reference

Spawn a **fresh** agent (`general-purpose`, never a fork: a fork inherits what you've seen) with [reference/blind-reference.md](reference/blind-reference.md), the day number and the scratchpad's `statement.md`.

- **When:** as soon as the statement and the input are in, in parallel with step 2.
- **What its prompt never holds:** a teammate's code, approach, answer or time, nor a hint like "make it faster than X".
- **What it writes:** `dayN-P-reference.ts`. It reports its answers, its corner cases and the scaled-up input it timed on: reuse that input in step 6.
- **When it reports:** add the reference to `index.ts`, and SendMessage the day's visualization agent that the reference file is in.

**The reference is never revised after the team's code is in.** If a teammate's solution turns out faster or cleaner, that's a crown for them, not a fix for the reference. Fix the reference only if it is wrong on an input the statement allows: send the failing case back to the same agent and note it in your report.

(Days 1–5 kept the references written before this rule; only later days use the blind writer.)

## 6. Benchmark

- **TypeScript:**

  ```sh
  bun .claude/skills/add-day/scripts/bench.ts N        # median of 20 runs after 3 warm-up, each on the real input, at most 10 s per solution
  ```

  Run the Java timing below in the background at the same time: the two don't share anything.

- **Java:**
  1. Copy `scripts/JavaBench.java` to the scratchpad. Never copy it into the repo.
  2. Paste Joel's methods into it unchanged. Only swap his hard-coded file path for `path`, and move `main`'s body into `run(path)` when the work happens in `main`.
  3. Run it:

     ```sh
     "/c/Program Files/Java/jdk-21/bin/java" <scratchpad>/JavaBench.java day-N/input.txt
     ```

     This JDK isn't on `PATH`; it times the code after a JIT warm-up.

Write each median down. It becomes the review's `timeMs` (0.44, 1.7, 9.6, 70, 473).

Then build a **scaled-up input** in the scratchpad (10× the real one or more, shaped like it: e.g. a 400×400 grid, 50,000 letters, a 10× barcode with a 10× pattern) and time **every** solution on it the same way, the reference and Joel's Java included. Those medians are the review's `scaledMs`, and the part's `scaledInput` names the input. Skip `bench.ts` for Joel's TypeScript port here: it isn't scored and can be far slower than his Java.

## 7. Prepare the blind review

1. **The skeleton.** Write `docs/src/days/day-XX/review.ts` with what isn't graded: each part's `problem` and `scaledInput`, and each solution's `language`, `timeMs` and `scaledMs`. Use empty `pros`/`cons` and placeholder scores.
2. **The blind copy.** It needs the visualization agent's `generator.ts`, for the five generated inputs, and `sample.txt`.
   - **If they aren't in yet:** wait for them with Monitor (an until-loop, from `docs/`, on `bun test src/days/day-XX/generator.test.ts` passing). Never build the copy without generated inputs.
   - **Build it** from the repo root:

   ```sh
   bun .claude/skills/add-day/scripts/blind.ts N --out <scratchpad>/blind-dayN --statement <scratchpad>/statement.md
   ```

   - **What it writes:** every solution under a shuffled letter (credits lines, function names and team names stripped), the inputs (real, samples, five generated seeds), every answer on every input and the measured times into `<out>/blind/`.
   - **The key:** the letter → author map goes to `<out>/key.json`, outside the blind folder.
3. **The leak check.** Grep the blind folder for the team's names, logins, "credits" and "reference". Fix `blind.ts` if anything turns up.

## 8. The blind review

1. **Spawn it.** Start another **fresh** `general-purpose` agent with [reference/blind-review.md](reference/blind-review.md), the blind folder, and the day's **statement notes**:
   - the rules;
   - the corner cases the statement allows;
   - the answers the site accepted on the real input and the examples' answers.

   Never name an author, and never say which letter is the reference.
2. **What it grades:** all four criteria for every letter, the reference included, with pros and cons. Performance comes from the README's ratios to the fastest letter, the one marked as the base: it gets a 10, and every other letter is graded by how many times slower it is. It writes `<out>/review.json`.
3. **Check its work, but don't regrade it.** Read the review against the rubric and [the fairness check](reference/reviews.md#the-fairness-check-before-saving):
   - Look for the same habit charged differently, a deduction without a con, or a rule misread.
   - Send each problem back to **the same agent** (SendMessage) with the rule it missed, and let it rescore. Never change its scores yourself: you know who wrote what.
   - **Send problems back once**, all of them in one message. If the rescored review still breaks a rule, don't start a third round: show the user the rule and the two readings, and let them decide.
   - If a rule itself was unclear, clarify it in `rubric.ts` and in the brief, and tell the user.
4. **Apply it.** From the repo root:

   ```sh
   bun .claude/skills/add-day/scripts/apply-blind.ts N --from <scratchpad>/blind-dayN
   ```

   It maps the letters back to names and takes the blind scores, pros and cons. It recomputes performance from the times against the part's fastest solution (`performanceIn`, the base from `fastestTimes`), the reference included, and stops if the reviewer's note differs. It keeps `problem`, `scaledInput`, times and an existing `approach`.
5. **The approach.** Write or adjust each `approach` so it describes the algorithm the visualization replays (step 9). It's descriptive, never graded.
6. **Test.** Run `cd docs && bun test`.

**Never score a new day to match the old days' notes:** the rubric is the bar, not the previous scores. If a rule has to change, change `rubric.ts`, tell the user, and re-run the blind review of every day.

## 9. Visualization

Build or update `meta.ts`, `sample.txt`, `generator.ts`, `model.ts` and `visualization.ts` with their tests. Every solution file gets a replay that follows **its own code exactly**.

**A fresh agent does it**, one per day (`general-purpose`), spawned right after step 3. Its prompt holds:

- the day number and its solution files;
- the scratchpad folder;
- the dev server's URL;
- [reference/visualizations.md](reference/visualizations.md) to follow. That guide holds the rules learned from past mistakes, the order of work (generator first, the reference's variant last), the budget and the audit checklist for each variant.

When the reference lands, SendMessage the agent that it's in. If the agent finishes before the reference does, send it back to add that variant when it lands.

Read its report against the audit checklist. Send fixes back to the same agent rather than making them yourself.

## 10. Rankings and site check

Nothing on the rankings is written by hand. All of it is computed from the `review.ts` files:

- **The standings:** the home page's "General ranking" card and the `/ranking/` page.
- **The place race**, **the strengths chart** and the **speed chart** (`timeMs`, with the reference shown as a tick).
- **The every-part matrix.**
- **The trophies on the code authors** and **the day preview on the home page**, which plays each part winner's solution.
- **The crowns** in each day's Review tab:
  - the performance crown for the part's fastest solution (`isFastest`), none when that's the reference, and a crown on each other criterion where a member's score beats the reference's (`crownsOver`). The reference gets no free 10s: it is graded blind, and its performance is timed against the part's fastest solution like everyone's;
  - the table of every member's crowns, by criterion, over every reviewed day (`crownTally`).

So "updating the rankings" means:

- **Complete data,** checked by a script, not by eye:

  ```sh
  bun .claude/skills/add-day/scripts/check-day.ts N        # several days: N M …; none: every day
  ```

  It fails on anything missing:
  - a solution file without a review, or a review without a file;
  - a missing `timeMs`, `scaledMs`, `scaledInput`, `approach` or pros;
  - a Java solution without `language: "java"`;
  - a performance note its times don't give;
  - a file not registered in `index.ts`, or not checked by `trace.test.ts`;
  - a sample with a trailing line break;
  - a committed `input.txt`.

  Fix every ✗ before you go on.
- **A visual check:** open `/ranking/`, `/rubric/` and `/` with `scripts/shot.mjs` and confirm the new day appears and the order follows from the reviews.

If you ever find a number written by hand on those pages, derive it from the reviews instead.

## 11. Finish

Do this **once for the whole run**, after every day's agents are done, not once per day.

1. From `docs/`, run `bun test` and `npx astro check`. All tests must pass with 0 errors.
2. After any visualization change, run `bun run og:capture` (it builds the site and uses the installed Chrome or Edge) and keep the new `og-capture.png`.
3. Run `check-day.ts` on every day of the run. The visualization agents already looked at their variants: screenshot `/ranking/` yourself, plus any page an agent's report flagged.
4. Stop the dev server you started.
5. Report to the user:
   - what you transcribed, and any spots you were unsure of;
   - each solution's answer, time and scores;
   - the bugs and weaknesses you found in each proposal. Never fix a teammate's code; report it.
6. Commit and push only when the user asks.

## Tools

| script | what it does |
|---|---|
| `scripts/bench.ts` | Runs and times every TypeScript solution of a day on the real input or `--input`, or only one author's with `--only <author>`. Reports the answer, median/min/max, the ratio to the reference and differing answers. `--budget <s>` (10 by default, 0 for none) caps each solution's timing at that many seconds, with at least 5 runs. |
| `scripts/check-day.ts` | Checks one or more days are complete: every solution file reviewed and timed, Java marked as Java, performance matching the times, every file in `index.ts` and `trace.test.ts`, samples without a trailing line break, the real input not committed. Exits 1 on any ✗. |
| `scripts/blind.ts` | Copies a day's solutions under shuffled letters with every trace of the author removed, plus inputs, answers and times, for the blind reviewer. The key goes outside the blind folder. |
| `scripts/apply-blind.ts` | Writes the blind reviewer's `review.json` into `review.ts`: letters mapped back to names, performance computed from the times. |
| `scripts/JavaBench.java` | Harness for timing a Java solution after a JIT warm-up. Copy it to the scratchpad, paste the code in, and launch it with the JDK's single-file launcher. |
| `scripts/shot.mjs` | Screenshots a page of the running dev server after given waits (`--dark`, `--width`, `--height`, `--pick <option value>` to choose a stage option first) and reports page errors. |
