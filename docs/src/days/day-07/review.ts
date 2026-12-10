import { defineReview } from "../../domain/review";

// Graded blind: the reviewer saw every file under a letter, the reference's too.
export default defineReview({
  1: {
    problem:
      "Each line places a named location: at given coordinates, at an offset from another location, or halfway between two. Many lines are unrelated, some names are defined more than once and some never: find the SHOVEL's coordinates.",
    scaledInput: "7,911 lines (10× the real), shuffled, with SHOVEL at the end of a chain 172 locations deep",
    solutions: {
      Aleix: {
        approach:
          "Reads every line into `locations`, a Map from each name to its list of `Action` closures, without working anything out. `resolveRecipe(locations.get(idToFind)!)` then runs SHOVEL's actions in order until one returns a point. An at action splits its own text; a between looks up `pointRecipe1` and `pointRecipe2`, returns null if either is undefined, resolves `point1` then `point2` and returns `point2 + (point1 - point2) / 2`; an offset resolves `pointTo` and adds `distance`. It recurses with no memo, so a name used twice is resolved again from scratch, and when an action returns null the next one is tried. It prints `SHOVEL [ x, y ]`.",
        scores: { correctness: 8, performance: 9, readability: 8, idiomatic: 6 },
        timeMs: 0.7,
        scaledMs: 5.95,
        pros: [
          "Right on the real input (16372,16681), the example, rnd1, rnd2 and the 10x input: trying each line in order and returning null on an undefined name gets past the duplicate dead-end lines.",
          "A real-like dead cycle (`GTPPQ is between BQN and SHWQG`, SHWQG undefined) is cut short by the `!pointRecipe1 || !pointRecipe2` check before any recursion.",
          "Short: one map of candidate lines and one `resolveRecipe` that tries them in order.",
        ],
        cons: [
          "Stack overflow on rnd3, and on an 11-line case whose answer is -3,3: `S is between Q and T` comes before `S is between U and V`, and Q depends on S through R. `resolveRecipe` keeps no set of names being resolved, so a name's dead first line can lead back to the name itself. A visited set, or working bottom-up from the `at` lines, would fix it.",
          "`parseAction` doesn't parse: each closure re-splits its string every time it is called, and with no memo a shared location is resolved again for each name that uses it. That is the slow step, 5.95 ms on the 10x input. The midpoint is written as `point2[0] + (point1[0] - point2[0]) / 2` where `(point1[0] + point2[0]) / 2` would do.",
          "Two habits around reading the lines. First, `get`, then `if (current) set(...) else set(...)` where `(locations.get(key) ?? [])` or `getOrInsertComputed` says it in one call. Second, needless copies: `[...current, parseAction(...)]` copies the whole list for every duplicate line instead of a `push`, and it splits then maps in `.split('\\n').map(l => l.split(' is '))` and twice in `.split(',').map(p => Number(p))`.",
          "Needless `as Point` on `return [pointTo[0] + distance[0], …] as Point`: the `Action` return type already types it, as the between branch shows.",
          "Annotations TypeScript already infers: `const locations: Locations = new Map<string, Action[]>()`, and `const distance: Point = … as Point`, where the `as` already gives the type.",
        ],
      },
      Arnau: {
        approach:
          'Reads every line into `positions`, one `Instruction` per name holding a list of position functions `posF` and a `found` flag; names a line uses get an empty `Instruction` through `fillIfEmpty`. An at line replaces the list with `posAt(point)` and sets `found`; later lines for a found name are ignored and the others are pushed onto `posF`. `getPosition` returns `posF[0]()` when found; otherwise it shifts the first function, pushes it back, runs it, stores the result as `[posAt(aux)]` and sets `found`, so every result is cached. `posBetween(insD.getPosition, insC.getPosition)` works out the line\'s second name first. A name with an empty `posF` prints "MECORRO!" and counts as (0,0). It prints `x,y`.',
        scores: { correctness: 7, performance: 8, readability: 5, idiomatic: 8 },
        timeMs: 1.01,
        scaledMs: 12,
        pros: [
          "Right on the real input (16372,16681) and the example (10185,13797).",
          "Once a location has been computed, `getPosition` caches it as `posAt(aux)` and never computes it again.",
          "Letting an `at` line override any other line for the same name handles the `at`-after-relative duplicates.",
        ],
        cons: [
          "Wrong on rnd1 (8509.75,7028.5 instead of 17024,14595), rnd2 and the 10x input. When a name's unworkable line comes before its workable one, `getPosition` runs that first line, and a name that is never defined counts as (0,0) instead of failing; the real input already has such names off SHOVEL's chain. It also overflows the stack on rnd3, and when an earlier line leads into a real-like dead cycle (`C is +5,+5 from BQN`, `BQN is +110,-399 from GTPPQ`, `GTPPQ is between BQN and SHWQG`), because nothing marks a name as being computed. Falling back to the next line on an undefined name, and keeping a visited set, would fix both.",
          'Dead code makes it hard to follow: `posMirror`, `invert`, `multiply` and `subtract` are never used, `insB` and `insE` are unused, there are commented-out calls and a "MECORRO!" debug print, and `getPosition` does a `shift`/`push` rotation that the next line overwrites.',
          "`fillIfEmpty` does `get`, then `if (!aux) set`, then `get(name)!`, where `getOrInsertComputed` or `??` says it in one call.",
          "Needless `!`: `return positions.get(name)!` right after `set` could return the new `Instruction` instead.",
          "The slow step is one closure per line plus a `split` and up to three regex tests on every line: 12 ms on the 10x input.",
        ],
      },
      Reference: {
        approach:
          "Works bottom-up. While reading the lines in place with its `Cursor`, every at line is `learn`ed at once (`known`, `newlyKnown`), and every other line becomes a rule that waits in `waitingOn` on the names it uses (a between on both). It then walks `newlyKnown` in order: each name's waiting rules fire once all their names are known, and `learn` adds the target unless it is already known. It stops as soon as SHOVEL is known and prints `x,y`.",
        scores: { correctness: 10, performance: 10, readability: 9, idiomatic: 10 },
        timeMs: 0.57,
        scaledMs: 3.14,
        pros: [
          "Right on every input, including a name whose first line loops back to it through other workable names (-3,3) and a real-like dead cycle `GTPPQ is between BQN and SHWQG` reached by an earlier line (10185,13797): rules only fire once their inputs are known, so cycles and dead ends never start.",
          "The header comment explains why it works bottom-up instead of chasing SHOVEL's rule top-down: dead ends, cycles and forward references all go away.",
          "`waitingOn.getOrInsertComputed(on, () => [])` and the `Rule` discriminated union keep the propagation loop to five lines.",
          "Fastest on both inputs: 0.57 ms on the real input and 3.14 ms on the 10x input.",
        ],
        cons: [
          "The hand-written char-code `Cursor` and the base-27 `Name = number | string` packing take about 50 lines, which a reader has to follow just to parse three line shapes that `split(' is ')` would cover.",
        ],
      },
    },
  },
  2: {
    problem: "Part 2 of the locations puzzle. No one sent code for it, so it counts as a 0 for every member.",
    solutions: {},
  },
});
