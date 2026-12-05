import { defineReview } from "../../domain/review";

// Graded blind: the reviewer saw every file under a letter, the reference's too.
export default defineReview({
  1: {
    problem:
      "The input is a row of microwave buttons: append a number, multiply, divide rounding down, replace one digit string with another, rewrite the value in octal, or delete the last digit. Starting from 0, add up every distinct number reachable with at most three presses.",
    scaledInput: "the real buttons, each repeated 10 times (90 buttons)",
    solutions: {
      Aleix: {
        approach:
          "parseButtons splits the line on spaces and parseButton turns each label into a closure (value * 10 + digit, value * factor, Math.floor, replaceAll on the string, toString(8), Math.floor(value / 10)). Then values starts as {0} and is replaced PRESSES = 3 times by a new Set of every value pushed through every button (flatMap), and the last values are summed.",
        scores: { correctness: 10, performance: 10, readability: 8, idiomatic: 10 },
        timeMs: 0.26,
        scaledMs: 0.41,
        pros: [
          "Right on real (18787), sample (4268) and all generated inputs, and on corner rows such as '[0] [1->0] [*0] [/1] [5] [oct] [bksp]' (2349).",
          "parseButton is one flat if-chain, one closure per button kind, easy to scan.",
          "The whole search is four lines with `flatMap` over the level.",
        ],
        cons: [
          "`values` holds only the last level, which the name and the 'one level per press' comment never say.",
        ],
      },
      Arnau: {
        approach:
          'makeFunction tests each "[...]" token against one regex per button and builds an Fn. solutions is a Map from number to an explored flag, starting with 0 → false; three times it takes the unexplored entries ([...solutions].filter(a => !a[1])), presses every button on each, sets every unseen result to false and marks the entry true. All the keys are summed.',
        scores: { correctness: 10, performance: 10, readability: 7, idiomatic: 7 },
        timeMs: 0.27,
        scaledMs: 0.33,
        pros: [
          "Right on real (18787), sample (4268) and all generated inputs, and on corner rows such as '[0] [1->0] [*0] [/1] [5] [oct] [bksp]' (2349).",
          "Each button kind is a small named factory (makeAppend, makeMult, makeDiv, replace, octal, bksp).",
        ],
        cons: [
          "A Map<number, boolean> read through tuple indices (`a[1]`, `solution[0]`) stands in for a seen Set plus a frontier; the comment 'add number to set' is on a Map.set.",
          "Annotations TypeScript already infers: `const file:string`, `const buttonArr:Fn[]`; `let result` is never reassigned.",
          "`if (!solutions.has(result)) solutions.set(result,false)` where `solutions.set(result, solutions.get(result) ?? false)` says it in one line.",
        ],
      },
      Joel: {
        language: "java",
        approach:
          'parseButtons finds every \\[(.*?)\\] with a Matcher and turns each command into a ButtonAction lambda: startsWith("*"), "/", contains("->"), "oct", "bksp", and anything else appends through String.valueOf and Long.parseLong. calculateReachableSum keeps currentLevel and nextLevel HashSets for depth 1 to 3, adding every result to allReachedNumbers, which is summed with a stream.',
        scores: { correctness: 10, performance: 10, readability: 8, idiomatic: 8 },
        timeMs: 0.25,
        scaledMs: 0.42,
        pros: [
          "Right on real (18787), sample (4268) and all generated inputs, and on corner rows such as '[0->9] [9->0] [7] [*3] [bksp] [/3] [oct]' (3688).",
          "The ButtonAction interface and one lambda per button kind keep the search free of parsing details; each branch is labelled with an example button.",
        ],
        cons: [
          "Dead branches suggest cases that cannot happen: bksp tests `current < 10` although `current / 10` already gives 0, and replace checks `result.isEmpty()` although the replacement is never empty.",
          "`catch (IOException e)` followed by `catch (Exception e)` in main.",
          "`Set<Long>` boxes every value in the hottest loop (`nextLevel.add(result)`, `allReachedNumbers.add(result)`).",
        ],
      },
      Reference: {
        approach:
          "Parses each token into a closure that works on numbers (a shift for appends, digit loops for replacements and octal). A breadth-first search three levels deep: each frontier value is pressed through every button, and only results not yet seen are added to the sum and to the next frontier.",
        scores: { correctness: 10, performance: 10, readability: 9, idiomatic: 10 },
        timeMs: 0.21,
        scaledMs: 0.34,
        pros: [
          "Right on real (18787), sample (4268) and all generated inputs, and on corner rows such as '[0] [1->0] [*0] [/1] [5] [oct] [bksp]' (2349) and '[0->9] [9->0] [7] [*3] [bksp] [/3] [oct]' (3688).",
          "The header comment says why a value seen before never needs pressing again, which is the one non-obvious step.",
          "sumReachable is a short, separate function with `presses` as a parameter.",
        ],
        cons: [
          "replace carries two implementations (digit arithmetic and a `String(value).replaceAll` fallback) where the one-line string version alone would do, and octalDigits rebuilds by hand what `Number(value.toString(8))` gives.",
        ],
      },
    },
  },
  2: {
    problem:
      "Same buttons, any number of presses, but the screen shows at most four digits: a press that would go past 9,999 does nothing. Add up every distinct number reachable.",
    scaledInput: "the real buttons, each repeated 10 times (90 buttons)",
    solutions: {
      Aleix: {
        approach:
          "The same parseButton closures as part 1. A breadth-first search: reachable starts as {0} and queue as [0], for…of walks the queue while it grows, and every result below LIMIT = 10000 not in reachable is added to both. reachable is summed.",
        scores: { correctness: 10, performance: 8, readability: 9, idiomatic: 10 },
        timeMs: 5.25,
        scaledMs: 31.3,
        pros: [
          "Right on real (41068008), sample (35332647) and all generated inputs, and on corner rows such as '[0] [1->0] [*0] [/1] [5] [oct] [bksp]' (6785834).",
          "The search is eight lines: one Set, one queue, one bound check `next < LIMIT && !reachable.has(next)`.",
          "Iterating `queue` with for-of while pushing to it gives a breadth-first search without index bookkeeping.",
        ],
        cons: [
          "String round trips in replace and oct (`Number(String(value).replaceAll(...))`, `Number(value.toString(8))`) on every press: 5.25 ms on the real input, 31.3 ms on 90 buttons.",
        ],
      },
      Arnau: {
        approach:
          "solutions is the Set of numbers still to explore and exploredSolutions those already done. solutions.forEach keeps visiting the values added while it runs: each result not explored and below maxNumber = 10000 is added (nothing happens when it is already waiting), then the value moves to exploredSolutions and is deleted. exploredSolutions is summed.",
        scores: { correctness: 10, performance: 8, readability: 7, idiomatic: 8 },
        timeMs: 6.96,
        scaledMs: 38.4,
        pros: [
          "Right on real (41068008), sample (35332647) and all generated inputs, and on corner rows such as '[0->9] [9->0] [7] [*3] [bksp] [/3] [oct]' (31256663).",
          "Splits pending (`solutions`) from done (`exploredSolutions`) values, so each value is pressed once.",
        ],
        cons: [
          "The search relies, without a word, on Set.forEach visiting values added during the loop and on deleting the current one; a plain queue would say it directly.",
          "Annotations TypeScript already infers: `const file:string`, `const buttonArr:Fn[]`; `let result` is never reassigned.",
          "String round trips on every press plus Set churn: 6.96 ms on the real input, 38.4 ms on 90 buttons.",
        ],
      },
      Joel: {
        language: "java",
        approach:
          "The same parseButtons lambdas as part 1. calculateAllReachableSum is a breadth-first search: visited and a LinkedList queue start with 0, every polled value is pressed through every button, and a result within MAX_DISPLAY_VALUE = 9999 that visited doesn't contain is added to both. visited is summed with a stream.",
        scores: { correctness: 10, performance: 9, readability: 8, idiomatic: 8 },
        timeMs: 2.86,
        scaledMs: 19.1,
        pros: [
          "Right on real (41068008), sample (35332647) and all generated inputs, and on corner rows such as '[8] [*7] [oct] [8->1] [0->8] [/9] [bksp] [2]' (29560242).",
          "MAX_DISPLAY_VALUE names the screen limit with a comment, and the search is a textbook queue/visited loop.",
          "The per-kind ButtonAction lambdas keep the search independent of the buttons.",
        ],
        cons: [
          "Same dead branches as part 1 (`current < 10` in bksp, `result.isEmpty()` in replace); the two nested ifs plus `contains` then `add` could be `if (nextVal <= MAX_DISPLAY_VALUE && visited.add(nextVal))`.",
          "`catch (IOException e)` followed by `catch (Exception e)` in main.",
          "`Set<Long>` and `Queue<Long>` box every value in the hottest loop.",
        ],
      },
      Reference: {
        approach:
          "The same parsing, with the floors written as | 0 and octal on three bits at a time. A breadth-first search over the 10,000 values: a Uint8Array of seen values and a Uint16Array queue, each value pressed through every button once, and the sum kept as values are found.",
        scores: { correctness: 10, performance: 10, readability: 9, idiomatic: 10 },
        timeMs: 1.2,
        scaledMs: 7.61,
        pros: [
          "Right on real (41068008), sample (35332647) and all generated inputs, and on corner rows such as '[0->9] [9->0] [7] [*3] [bksp] [/3] [oct]' (31256663).",
          "The header comment explains why an over-limit press can simply be skipped (it loops back to the same value) and why 10,000 slots suffice.",
          "The typed `seen` and `queue` arrays fit the bounded value space exactly: 1.2 ms on the real input.",
        ],
        cons: ["Same two-implementation replace and hand-built octal as part 1, where `Number(value.toString(8))` would do."],
      },
    },
  },
});
