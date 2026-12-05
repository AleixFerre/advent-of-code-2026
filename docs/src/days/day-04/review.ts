import { defineReview } from "../../domain/review";

export default defineReview({
  1: {
    problem:
      "Each line is a barcode of six colours, with ? where a colour is unreadable. A printer repeats a list of k colours until the barcode is long enough: find the smallest k whose repetition matches every known colour, and add those k up over all the barcodes.",
    scaledInput: "a list 10× as long (200,000 colours)",
    solutions: {
      Aleix: {
        approach:
          "getMinimumInstructions tries k = 1, 2, … below the length: it walks every position, skips ? (isUnknown), stores the first colour of each slot i % k in a visited Map and jumps to the next k (continue outer) on the first colour that differs. If no shorter k fits it returns the length without checking it.",
        scores: { correctness: 10, readability: 8, performance: 9, idiomatic: 8 },
        timeMs: 1,
        scaledMs: 12,
        pros: [
          "Right on both examples, generated inputs, one-colour barcodes and all-? lines",
          "Stopping below the length is a neat shortcut: a k as long as the barcode always fits, so it's never checked",
          "The labelled continue outer reads as \"this k is out\" and leaves the loop at the first clash",
        ],
        cons: [
          "visited says nothing about what it holds: it is the colour picked for each slot of the pattern",
          "A Map per k where an array would do: 1 ms against the reference's 0.63 ms, 2.4× on a 10× list",
          "visited.get(codeIndex)! needs a comment to explain away the !, and the return types are ones TypeScript infers",
        ],
      },
      Arnau: {
        approach:
          "Trims the file and spreads every line into an array of colours. minPeriod tries size = 1, 2, … up to the length, and fits runs barcode.every over every position: ? passes, the first colour of each slot n % size goes into refs, and a different one makes every stop. The sizes are summed with reduce.",
        scores: { correctness: 10, readability: 7, performance: 9, idiomatic: 7 },
        timeMs: 1.2,
        scaledMs: 13,
        pros: [
          "Right on both examples, generated inputs, one-colour barcodes and all-? lines",
          "Short and to the point: two small named functions, each with a one-line comment saying what it does",
          "every stops at the first clash on its own, with no flag or label",
        ],
        cons: [
          "i is the slot here and n the position, the reverse of what most readers expect from i",
          "A new refs array for every size and every line spread into characters: 1.2 ms against 0.63 ms for the reference, 2.6× on a 10× list",
          "every's callback writes into refs: a predicate with side effects, which a plain for loop would make obvious",
          "Spreads every line into an array of one-letter strings although a string can be indexed, and annotates types TypeScript infers",
        ],
      },
      Joel: {
        language: "java",
        approach:
          "calculateTotalInstructions streams the lines with Files.lines, drops blank ones and sums findMinInstructionLength over them. That tries every patternLength from 1 up to the length, and isPatternPossible fills a char[] pattern with each slot's first colour, skipping ?, returning false on the first different one.",
        scores: { correctness: 10, readability: 9, performance: 10, idiomatic: 10 },
        timeMs: 0.61,
        scaledMs: 4.2,
        pros: [
          "Right on both examples, generated inputs, one-colour barcodes and all-? lines",
          "The comments say why the first patternLength that fits is the minimum",
          "A char[] with 0 as \"no colour yet\": as fast as the reference, here (0.61 ms) and on a 10× list (4.2 ms against 5 ms)",
          "Clean stream pipeline with try-with-resources: filter, mapToLong, sum",
        ],
        cons: [
          "findMinInstructionLength's last return is never reached (the loop always returns by the length), and nothing says so",
        ],
      },
      Reference: {
        approach:
          "Walks the lines in place on the file's text. For each k below the length, a cheap screen first compares neighbours i and i + k and stops at the first two known colours that differ; only a k that survives it gets the full slot check. If nothing shorter fits, the length is the answer.",
        scores: { correctness: 10, readability: 10, performance: 10, idiomatic: 10 },
        timeMs: 0.63,
        scaledMs: 5,
        pros: [
          "No copy of any line",
          "The neighbour screen rejects most k after a few reads; the comment explains why the full check is still needed",
        ],
        cons: [],
      },
    },
  },
  2: {
    problem:
      "Same list, but it's really one barcode: join all the lines and find the fewest instructions for that single 20,000-colour barcode.",
    scaledInput: "a 10× barcode (200,000 colours, pattern 10× as long)",
    solutions: {
      Aleix: {
        approach:
          "Joins the lines with split('\\n').join('') and calls the same getMinimumInstructions as part 1: every k, every position, a visited Map per k.",
        scores: { correctness: 10, readability: 8, performance: 1, idiomatic: 7 },
        timeMs: 24,
        scaledMs: 3600,
        pros: ["Right on the real input, the example and generated barcodes", "Part 1's function reused unchanged: the join is the only new line"],
        cons: [
          "Every k fills its Map from scratch, so a k can't clash before about k positions in: quadratic, 24 ms on the real input (30× the reference's 0.8 ms) and 3.6 s on a 10× barcode (680× the reference's 5.3 ms)",
          "Walks the ? too, two colours in three, on every k",
          "Same visited name and ! as part 1",
          "let total is never reassigned",
        ],
      },
      Arnau: {
        approach:
          "Removes the line breaks with trim().replace(/\\r?\\n/g, \"\"), spreads the barcode into an array and runs part 1's minPeriod on it.",
        scores: { correctness: 10, readability: 7, performance: 2, idiomatic: 7 },
        timeMs: 9.2,
        scaledMs: 1200,
        pros: ["Right on the real input, the example and generated barcodes", "Reuses part 1's functions as they are"],
        cons: [
          "Same quadratic search as Aleix's: 9.2 ms on the real input (11× the reference) and 1.2 s on a 10× barcode (220×)",
          "A fresh refs array per size, and every walks the ? too",
          "Same side effects inside every, swapped i/n names and inferred annotations as part 1",
        ],
      },
      Joel: {
        language: "java",
        approach:
          "Reads the file char by char into a StringBuilder, skipping whitespace. Then copies the positions and colours of the known characters into knownIndices and knownValues, so every patternLength only loops over those; one patternTracker is reused, and the slots each round filled (modifiedInThisRound) are reset afterwards.",
        scores: { correctness: 10, readability: 8, performance: 4, idiomatic: 8 },
        timeMs: 5.3,
        scaledMs: 480,
        pros: [
          "Right on the real input, the example and generated barcodes",
          "Real insight: skipping the ? up front makes every round about three times shorter, and the comment says so",
          "Reuses one patternTracker and resets only what it touched: the fastest of the team, 5.3 ms",
        ],
        cons: [
          "Still the same search: a round can't clash before its slots fill, so it stays quadratic: 5.3 ms against the reference's 0.8 ms, and 0.48 s on a 10× barcode (90×)",
          "isPossible takes five parameters, three of them the parallel arrays and their count",
          "modifiedInThisRound is a new List<Integer> every round: boxing in the hot loop, where an int[] and a count would do",
          "Reading one char at a time into a StringBuilder takes eight lines that Files.readString(path).replaceAll(\"\\\\s\", \"\") does in one",
        ],
      },
      Reference: {
        approach:
          "Same search as part 1 on the joined barcode: every k below the length is first screened on neighbours i and i + k, which stops at the first clash after a handful of reads, and only a k that survives gets the full check.",
        scores: { correctness: 10, readability: 10, performance: 10, idiomatic: 10 },
        timeMs: 0.8,
        scaledMs: 5.3,
        pros: [
          "0.8 ms on the real input, and 5.3 ms on a 10× barcode where the others take 0.5 to 3.6 s",
          "The screen doesn't need the slots filled, so a wrong k is out in a few reads, not after about k of them",
          "The comment explains why a k that survives the screen still needs the full check",
        ],
        cons: [],
      },
    },
  },
});
