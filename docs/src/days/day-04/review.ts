import { defineReview } from "../../domain/review";

// Graded blind: the reviewer saw every file under a letter, the reference's too.
export default defineReview({
  1: {
    problem:
      "Each line is a barcode of any length in six colours, with ? where a colour is unreadable. A printer repeats a list of k colours until the barcode is long enough: find the smallest k whose repetition matches every known colour, and add those k up over all the barcodes.",
    scaledInput: "a list 10× as long (200,000 colours)",
    solutions: {
      Aleix: {
        approach:
          "getMinimumInstructions tries k = 1, 2, … below the length: it walks every position, skips ? (isUnknown), stores the first colour of each slot i % k in a visited Map and jumps to the next k (continue outer) on the first colour that differs. If no shorter k fits it returns the length without checking it.",
        scores: { correctness: 10, performance: 9, readability: 7, idiomatic: 9 },
        timeMs: 1,
        scaledMs: 12,
        pros: [
          '7823 on real.txt and 16 on sample.txt; right on all-? lines, length-1 lines, "rrrrrrr" (1) and "r?b" (3).',
          "Short: one helper with a labelled `continue outer` that drops a k on the first clash.",
          "The loop stops at k < code.length and returns code.length, so the always-fitting full length needs no check.",
        ],
        cons: [
          "visited holds each slot's colour, not places already visited, and codeIndex is the slot in the printer's loop, not an index into the code.",
          'The comment "We checked before, and if not exists, it adds it and continues, so this does not get executed" is hard to parse; it only means get can\'t return undefined here.',
          "`if (!visited.has(codeIndex)) { visited.set(…) }` then `visited.get(codeIndex)!`: one get with an undefined check does it without the has or the `!`.",
        ],
      },
      Arnau: {
        approach:
          "Trims the file and spreads every line into an array of colours. minPeriod tries size = 1, 2, … up to the length, and fits runs barcode.every over every position: ? passes, the first colour of each slot n % size goes into refs, and a different one makes every stop. The sizes are summed with reduce.",
        scores: { correctness: 10, performance: 8, readability: 7, idiomatic: 7 },
        timeMs: 1.2,
        scaledMs: 13,
        pros: [
          '7823 on real.txt and 16 on sample.txt; right on all-? lines, length-1 lines, "rrrrrrr" (1) and "r?b" (3).',
          "Two small named helpers, fits and minPeriod, each with a one-line comment on what it tests.",
          "emptyColor names the '?' and doubles as the empty-slot marker in refs.",
        ],
        cons: [
          "Single-letter names in the core loop: s for the colour, n for the position, i for the slot, a for the line.",
          "The every callback both fills refs and decides the answer in four branches, and minPeriod ends in a `return 0` its loop (up to barcode.length) never reaches on a real line; a for loop with an early return would say it more directly.",
          "fits writes into refs from inside barcode.every: a side effect in an every callback.",
          "`split(...).map(a=>[...a])` copies every line into a char array where indexing the string works.",
          "`const file:string` restates the string type Bun.file(path).text() already gives.",
        ],
      },
      Joel: {
        language: "java",
        approach:
          "calculateTotalInstructions streams the lines with Files.lines, drops blank ones and sums findMinInstructionLength over them. That tries every patternLength from 1 up to the length, and isPatternPossible fills a char[] pattern with each slot's first colour, skipping ?, returning false on the first different one.",
        scores: { correctness: 10, performance: 10, readability: 9, idiomatic: 10 },
        timeMs: 0.61,
        scaledMs: 4.2,
        pros: [
          '7823 on real.txt and 16 on sample.txt (run as Java too); right on all-? lines, length-1 lines, "rrrrrrr" (1) and "r?b" (3).',
          "Names that say what they hold: patternLength, patternIndex, currentChar.",
          "isPatternPossible's doc states the actual condition: every known barcode[i] must match pattern[i % patternLength].",
          "Files.lines with filter and mapToLong(...).sum() reads the whole pipeline in one statement.",
        ],
        cons: ["The loop already goes up to barcodeLength, which always fits, so the final `return barcodeLength` is dead code."],
      },
      Reference: {
        approach:
          "Walks the lines in place on the file's text. For each k below the length, a cheap screen first compares neighbours i and i + k and stops at the first two known colours that differ; only a k that survives it gets the full slot check. If nothing shorter fits, the length is the answer.",
        scores: { correctness: 10, performance: 10, readability: 8, idiomatic: 10 },
        timeMs: 0.63,
        scaledMs: 5,
        pros: [
          '7823 on real.txt and 16 on sample.txt; right on all-? lines ("???" gives 1), length-1 lines, "rrrrrrr" (1) and "r?b" (3, the full length).',
          "The block comment explains why the neighbour scan alone isn't enough: two colours of a slot can clash across a '?' (\"r?b\" with k = 1).",
          "fitsEverySlot keeps one char code per slot in a Uint16Array, with 0 meaning no colour yet: no Map, no strings.",
        ],
        cons: [
          "Lines are found by hand with indexOf and (from, to) offsets threaded through three functions; text.split('\\n') would read in one line.",
          "checkCharacters, the STRAY regex and the CR trimming handle inputs the puzzle never gives, and are code a reader has to get through first.",
        ],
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
        scores: { correctness: 10, performance: 1, readability: 7, idiomatic: 7 },
        timeMs: 24,
        scaledMs: 3600,
        pros: [
          "1803 on real.txt and 16 on sample-2.txt; 1 when every line is all '?', 5 on \"rrrrg\" (full length).",
          "Reuses part 1's helper unchanged: only the joining of the lines is new.",
        ],
        cons: [
          "Same names and muddled has/get comment as part 1 (visited, codeIndex), plus total for a single barcode's answer.",
          "`visited.has` then `set`, then `visited.get(codeIndex)!`: one get with an undefined check does it without the has or the `!`; with a new Map per k this costs 24 ms on the real input and 3600 ms on the 200,000-colour barcode.",
          "`let total` is never reassigned: const.",
          "`.split('\n').join('')` builds an array of lines only to glue it back; replaceAll('\n', '') does it in one call.",
        ],
      },
      Arnau: {
        approach:
          'Removes the line breaks with trim().replace(/\\r?\\n/g, ""), spreads the barcode into an array and runs part 1\'s minPeriod on it.',
        scores: { correctness: 10, performance: 2, readability: 7, idiomatic: 7 },
        timeMs: 9.2,
        scaledMs: 1200,
        pros: [
          "1803 on real.txt and 16 on sample-2.txt; 1 when every line is all '?', 5 on \"rrrrg\" (full length).",
          'The whole change from part 1 is one line: `replace(/\\r?\\n/g,"")` before minPeriod.',
        ],
        cons: [
          "Same single-letter names (s, n, i), four-branch every callback and unreachable `return 0` as part 1.",
          "fits writes into refs from inside barcode.every: a side effect in an every callback.",
          "`[...file.trim().replace(...)]` spreads 20,000 characters into an array where indexing the string works.",
          "`const file:string` restates the string type Bun.file(path).text() already gives.",
          "Each size runs every over the whole char array with a fresh refs: 9.2 ms on the real input, 1200 ms on the 200,000-colour barcode.",
        ],
      },
      Joel: {
        language: "java",
        approach:
          "Reads the file char by char into a StringBuilder, skipping whitespace. Then copies the positions and colours of the known characters into knownIndices and knownValues, so every patternLength only loops over those; one patternTracker is reused, and the slots each round filled (modifiedInThisRound) are reset afterwards.",
        scores: { correctness: 10, performance: 4, readability: 8, idiomatic: 8 },
        timeMs: 5.3,
        scaledMs: 480,
        pros: [
          "1803 on real.txt and 16 on sample-2.txt (run as Java too); 1 when every line is all '?', 5 on \"rrrrg\" (full length).",
          "Skipping the '?' once up front, with a comment saying why (\"Prevents from looping over thousands of '?' in every iteration\").",
          "patternTracker is allocated once and reset only where it was written, and the comment says so.",
        ],
        cons: [
          "conflictNotFound is a negated flag; a plain `return false` on the clash (after the reset) would need no flag.",
          "Same dead `return barcodeLength` after a loop that already reaches barcodeLength.",
          "modifiedInThisRound is a List<Integer>: every slot written in the hottest loop is boxed; an int[] with a counter would do.",
          'The file is read char by char into a StringBuilder by hand; Files.readString(path).replaceAll("\\\\s", "") does it in one call.',
          "Every patternLength scans all the known colours until a clash: 5.3 ms on the real input, 480 ms on the 200,000-colour barcode.",
        ],
      },
      Reference: {
        approach:
          "Same search as part 1 on the joined barcode: every k below the length is first screened on neighbours i and i + k, which stops at the first clash after a handful of reads, and only a k that survives gets the full check.",
        scores: { correctness: 10, performance: 10, readability: 9, idiomatic: 10 },
        timeMs: 0.8,
        scaledMs: 5.3,
        pros: [
          "1803 on real.txt and 16 on sample-2.txt; 1 when every line is all '?', right when the joined barcode's answer is its full length (\"rrrrg\" gives 5).",
          "The neighbour scan rejects a wrong k after a handful of reads: 0.8 ms on the real input, 5.3 ms on the 200,000-colour barcode.",
          'The block comment says why the full slot check is still needed after the neighbour scan ("r?b" with k = 1).',
        ],
        cons: ["The STRAY check in parseBarcode guards against characters the puzzle never gives, and is the first thing a reader meets."],
      },
    },
  },
});
