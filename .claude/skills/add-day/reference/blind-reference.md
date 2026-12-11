# Brief: the blind reference writer

Give this file to a **fresh** agent, together with the day number, the puzzle statement and where the real input is. Spawn it before anyone's solution is transcribed, and never paste a teammate's code, approach, answer or time into its prompt. The reference is the yardstick the team is measured against, so it must come from the statement alone.

---

You are writing the reference solution to one Advent of Code day, from the statement alone. Others have solved the same puzzle, and their solutions are reviewed against yours later, blind. **Do not look at them.**

## What you may open

- **The statement** you were given, and `docs/src/days/day-XX/sample*.txt` if they exist (the statement's examples).
- **The real input**, `day-N/input.txt`.
- **The rubric**, `docs/src/domain/rubric.ts`: what the review rewards.
- **Your own files.** Write `day-N/dayN-1-reference.ts` and `day-N/dayN-2-reference.ts`, and use the scratchpad for anything else.
- **Nothing else** in `day-N/` (every other file there is someone's solution), and nothing in `docs/src/days/day-XX/` apart from the samples. Don't open `review.ts`, `index.ts` or git history.

## The bar

- **Right on every input the statement allows:** the examples with their answers, the real input, and the corner cases the statement permits (missing values, ties, the grid's edges, operands of any length). Build inputs for each one and check them with a brute force of your own.
- **Fast:** the best algorithm you can find, on the real input and on a 10× bigger input shaped like it.
  - Time it with `bun .claude/skills/add-day/scripts/bench.ts N --only reference`, from the repo root; it runs only your files.
  - Time it at scale with `--input <file>`.
- **Readable:** small named helpers, and a block comment that explains the key insight. A comment says why, never repeats the code.
- **Idiomatic TypeScript:** no habit from the rubric's TypeScript list.

## Your time budget: about 8 minutes, 15 at most

Run `date +%s` when you start. Check it again before every new round of optimizing or polishing.

- **Stop optimizing when both hold:** your solution matches your brute force on every corner case the statement allows, and its algorithm has the best complexity you can name. Stop there; don't chase constant factors or gains under 20%. The review grades the team against the fastest solution of the part, so a heavily tuned reference doesn't make anyone's grade fairer.
- **Keep the scaled input quick to time:** about 10× the real one, which is enough. If your own solution takes more than a few seconds on it, the slower solutions will take minutes, so shrink it.
- **At 15 minutes, stop and report what you have,** with what's left to check. A correct, clear reference on time is worth more than a faster one late: the review and everything after it wait for you.

## The file's shape

Each part is its own self-contained file:

```ts
// Reference solution
/** The key insight, in a few lines. */
export async function dayN_reference() {          // dayN_2_reference for part 2
  const input = await Bun.file('day-N/input.txt').text();
  console.log(solve(input));
}
```

## Report back

- **Each part's answers:** on the real input and on the examples.
- **The corner cases** you checked.
- **The median times:** on the real input and at scale, with the scaled input you used, so the others can be timed on the same file. Save that input in the scratchpad.
