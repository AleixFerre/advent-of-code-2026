# Visualizations

Each day has one canvas visualization. Every solution file of a part is a **variant** of it, and the replay must follow **that file's code exactly**. The point is to compare proposals, so the differences between them must show on screen. When two replays look alike, it must be because the two pieces of code really do the same thing.

## Working as the day's visualization agent

The visualization is built by its own agent, one per day. It starts as soon as the team's code is transcribed and registered, in parallel with the reference and the review. Its prompt gives:

- the day number and its solution files;
- the scratchpad folder to work in;
- the dev server's URL, which the main session already started. **Never start another server**: use the one you were given.

**Your time budget: about 15 minutes, 25 at most.** Run `date +%s` when you start, and check it before each new round of fixes.

**Work in this order:**

1. **`sample.txt`, `generator.ts` and `generator.test.ts` first.** The blind review's inputs come from the generator, so the review waits for it. Make the test pass before you move on.
2. **The team's variants:** model, trace, drawing and tests, one variant at a time, each audited against its file (below).
3. **The reference's variant.** Its file may not exist yet when you start. The main session sends you a message when it lands. If you finish everything else first, report back and say the reference variant is still to do. Never invent it.

**Keep checks cheap while you iterate:**

- **Tests:** run your day's tests only, `cd docs && bun test src/days/day-XX`.
- **`npx astro check`:** run it once, before you hand back. Report only errors in your own day's files: other days may be mid-change by other agents.
- **`og:capture`:** never run it. It builds the whole site, and the main session runs it once at the end.
- **Screenshots:** one fixed round of `shot.mjs` (see [Verify](#verify)), then re-shoot only what you changed.

**Report back in about 10 lines:**

- what each variant shows that's distinctive;
- the answers the replay shows on the sample, which must equal the bench's;
- anything you couldn't make faithful;
- the paths of the screenshots that show a problem, if any.

Never paste full screenshots or test logs: the main session coordinates every day at once and needs its context.

**Read first:**
- `docs/README.md`: the contract, options, timelines, sound, inputs and link previews.
- `docs/src/domain/visualization.ts`: `VizContext`, `Timeline`, `Trace`, `Chapter`.
- Days 1–3 in `docs/src/days/`, the working examples:
  - **Day 3:** one sweep with bounded and unbounded variants, plus pair-based variants.
  - **Day 2:** a walk; a closed formula; a move-by-move simulation; a single-pass minimum.
  - **Day 1:** counting and sorting, including Java's `HashMap` order.

## The files of a day

| file | role |
|---|---|
| `meta.ts` | `defineDay({ title, description, previewFrame? })`. `title` is the puzzle's title; `description` says what the canvas shows. |
| `sample.txt` | The puzzle's example, with **no trailing newline**. Add `sample-edge.txt` when an edge case deserves its own sample. |
| `generator.ts` | `defineGenerator(rng => text)`: random inputs **shaped like the real one**. Match the real input's value ranges, distinct counts, ties and structure (look at its statistics, never its answer). **No trailing newline.** Pin the shape down in `generator.test.ts`. |
| `model.ts` | A pure, step-by-step solver: **one path per variant** whose algorithm differs at all, with a doc comment describing each variant and naming its file. |
| `visualization.ts` | `defineVisualization({ options, run })` → `play(timeline)`. `draw(t)` depends only on `t`. It reads the theme from CSS variables and redraws in `onThemeChange` and `onResize`. |
| `trace.test.ts`, `generator.test.ts` | Each model must match its file, and every traced line must exist once in its file (see below). |

Inputs reach `run` as `ctx.input` (generated or uploaded, normalized to `\n` with no trailing newline). The sample is the visualization's own import. **The site never reads `day-N/input.txt`.**

Which variant runs: `ctx.variant` is `undefined` for Aleix (the main solution) and `"arnau"`, `"joel"` or `"reference"` otherwise. For Joel, the code panel shows the **Java** file, so trace his Java.

## The rule: replay the code, not the idea

Each of these went wrong at least once in days 1–3:

1. **Loop bounds as written.** If the code tries candidates that go off the grid, out of range or past the end and fail there, the replay tries them too and shows them failing. Mark them "undefined" for a TS read past the end, or "not in set" for a Java `HashSet` lookup. Never filter them out because they "can't matter".
   - Day 3, Aleix: `size < table[i].length` and `rotation` from `-size` to `size - 1`, with no pruning.
   - Joel's pairs try every `B`, even when `C` or `D` falls off the grid.
2. **Iteration order as the runtime gives it.**
   - Reading order or column groups (`Map.groupBy` keeps first-seen column order).
   - JS `Map`/`Set` iterate in insertion order.
   - **Java `HashMap`/`groupingBy` iterate in hash order:** emulate it with `day-01/java-hash-map.ts`, which covers head insertion, resize timing and tree bins, checked against a real JDK.
   - Stable sorts keep that order for ties, so ties show up in the runtime's order.
3. **Check order and short-circuits.** `a && b && c` checks `a` first and stops at the first miss, so show the checks in the file's order and skip the ones that never run. Give each variant its own check order (e.g. `CHECK_ORDER` / `ALT_CHECK_ORDER` in day 3).
4. **Data structures and operations as used:** grid reads vs set lookups, `indexOf` scans over a shrinking string, `deleteCharAt`, a map of pairs (`cheatmap`), counting ×4 and then `/ 4`, `break` vs `continue`.
5. **The input exactly as the code sees it.** Code that splits without trimming sees what the input really contains. The site's inputs have no trailing newline, like the real input, so the replay gives the code's real answer. If a solution gives a wrong answer on the shown input, the replay shows that wrong answer; it never shows the "right" one.
6. **Never borrow another variant.** Never let a variant fall back to Aleix's model, trace, labels or captions. If an algorithm is shared, the model may be shared, but each variant still gets:
   - its own trace lines, taken from its file;
   - its own variable names in vars, labels, captions and the status line (`res`, `count`, `totalDistanceRobot`, `edgecase`, `program.length`).
7. **The file's names, not concepts.** If the code calls it `leterCount`, the label says `leterCount`. Don't invent terms ("skipped", "full laps") the code doesn't have.
8. **Trace variables only where they exist.** `vars` show only what exists at that point of the code. Java's `counts` doesn't exist until `collect` returns, and a method that returns a list has no `product`.

The comparison is the point, so make each variant's distinctive move visible: Arnau's tilt only opens one way, Joel's radar finds every square four times, and the reference stops early once `D` falls off the grid.

## The trace (code panel)

`trace(t)` returns `{ line, vars }`.

- **`line`:** text that appears in **exactly one line** of the file shown for that variant (the `.java` for Joel). The panel highlights the first line that contains it, so pick a distinctive snippet.
- **`vars`:** the file's own variable names with their values at that moment, in the order a reader meets them.

Keep each variant's line texts in an exported table (`WALK_CODES`, `SIM_CODE`, `LOWEST_CODE`, `INLINE_CODE`, `PAIRS_CODE`…). Then test them, as `day-02/trace.test.ts` does:

```ts
async function expectOnce(file: string, texts: string[]) {
  const lines = (await Bun.file(new URL(`../../../../day-N/${file}`, import.meta.url)).text()).split("\n");
  for (const text of texts) expect({ text, count: lines.filter((l) => l.includes(text)).length }).toEqual({ text, count: 1 });
}
```

## Testing the models against the code

For each variant, port its file **line by line** into the test (as `day-03/generator.test.ts` does with `reference1`, `referenceAlt`, …) and check:

- **The answer:** the model's total equals the port's on the sample, the edge samples and several generated seeds.
- **The candidates:** what the model replays is what the loops try, in the loops' order. Count them per base and compare them one by one (see "part 2's candidates are day3-2-aleix.ts's loops").
- **Variant-specific behaviour:** order of ties, which corner is checked first, `count / 4`, and so on.

**Keep models fast at real size.** When the code tries millions of candidates, number them arithmetically instead of storing each one (day 3's `unboundedIndex`), and only build objects for what gets drawn. For example, day 2's `simulate()` reproduces Joel's `indexOf` positions in O(n log n) with per-colour queues and a Fenwick tree.

## Pacing, drawing and sound

- **Two levels of detail:**
  - On the **sample**, every step gets its own beat, with the checks shown one by one.
  - On the **generated input**, each base or move is swept in one go.
- **Auto speed:**
  - start slow, then accelerate (`1 + (k / 12) ** 2`);
  - brake before the scan ends and before the answer;
  - keep it within the player's range (0.25×–256×);
  - squeeze the final count into ~20% of the run (`fitCount` in day 3).
- **Chapters:** name the stretches of the seek bar ("Scan", "Count", or each colour run). Keep them wide enough for their labels.
- **Style:**
  - blueprint look (thin strokes, dotted grid, accent ink, translucent label pills);
  - colours from `--accent`, `--surface`, `--text`, `--muted`, `--ink-soft`, `--ink-tint`, `--border` and `--grid-dot`;
  - labels clamped inside the canvas.
- **Sound:** `cues` in F# major pentatonic (`scaleStep`): a `pop` or `tick` per step, a `coin` per find (higher for bigger finds), and a `boom` plus `jackpot` on the answer.
- **The status line:** where the run is and the running count, using the file's names.

## Audit each variant before you call it done

For each solution file, read it **line by line** and write down:

1. its loops and their exact bounds (including tries that go out of range);
2. the order it visits things in;
3. each check and its short-circuit order;
4. its data structures and how they iterate;
5. what it counts and how it turns that into the answer;
6. what it prints.

Then compare that list with the model (candidates, order, total), the drawing (labels, captions, footers, chapter names), the trace (line texts, vars) and the status line. Any mismatch is a bug in the replay, so fix it there. Never change the solution to fit the replay.

## Verify

```sh
cd docs && bun test src/days/day-XX             # while iterating; then once: npx astro check
node ../.claude/skills/add-day/scripts/shot.mjs <server>/day/N/part/P/<variant>/ <scratchpad>/vP.png 2500 4000
node ../.claude/skills/add-day/scripts/shot.mjs <server>/day/N/part/P/ <scratchpad>/race.png 8000 --pick race   # an option other than the default
```

**The screenshot round**, about 12 shots for a day with four authors:

- every variant of both parts on the sample, mid-run and at the end (two waits in one call);
- each part on one generated input (`--pick` it);
- one variant in `--dark`.

Look at each shot yourself. Check that:

- there are no page errors;
- the highlighted line follows the animation;
- the variables use the file's own names;
- the final answer equals what the bench printed for that file on the same input.

After fixing something, re-shoot only the pages it touches. The main session refreshes `og-capture.png` (`bun run og:capture`) once all the days of the run are done.
