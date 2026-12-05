import { defineReview } from "../../domain/review";

export default defineReview({
  1: {
    problem:
      "The input is a list of ID numbers, one per line. Count how many times each ID appears, take the three IDs that appear most often and multiply them together.",
    scaledInput: "20,000 IDs",
    solutions: {
      Aleix: {
        approach:
          "Parses every line as a number, counts them in a Map with a for…of loop, sorts the entries by count (descending) with toSorted, keeps the first three and multiplies them with reduce.",
        scores: { correctness: 10, readability: 8, performance: 10, idiomatic: 7 },
        timeMs: 0.44,
        scaledMs: 1.8,
        pros: [
          "Right on the real input, the example and generated lists",
          "Clear names (frequencies, allList) and the whole job, product included, in one short function",
          "Single pass to count, one sort: on a par with the reference (0.44 ms against 0.5 ms)",
        ],
        cons: [
          "The whole sort/slice/map/reduce chain is crammed into one long line",
          "if (!current) … else … takes four lines where (get(num) ?? 0) + 1 takes one",
          "Needless copies: entries().toArray() is already a new array, so toSorted copies it again (sort would do)",
          "Annotations TypeScript already infers (Map<number, number>, number[])",
        ],
      },
      Arnau: {
        approach:
          "Counts the IDs into a Map with forEach and has/get/set, copies the entries into a new Map sorted by count (descending), then reads entries 0, 1 and 2 to multiply them.",
        scores: { correctness: 10, readability: 6, performance: 10, idiomatic: 6 },
        timeMs: 0.48,
        scaledMs: 1.7,
        pros: [
          "Right on the real input, the example and generated lists",
          "Straightforward count-then-sort, with the product computed",
          "As fast as the reference on the real input and on 20,000 IDs",
        ],
        cons: [
          "Cryptic names: arr holds the lines, resArr is a Map, not an array",
          "The same spread-and-read expression written three times to get three entries",
          "var instead of const/let, and has, then get with a !, then set where (get(b) ?? 0) + 1 says it in one call",
          "Five copies of the entries: spread to sort, into a new Map, then spread three more times to read one entry each",
        ],
      },
      Joel: {
        language: "java",
        approach:
          "Streams the file's lines, drops the blank ones and counts them with Collectors.groupingBy(identity, counting()), then streams the entries sorted by count in reverse and returns the first three; multiplying them is left to the caller.",
        scores: { correctness: 6, readability: 9, performance: 10, idiomatic: 9 },
        timeMs: 0.44,
        scaledMs: 1.5,
        pros: [
          "Textbook modern Java: one stream with groupingBy + counting, then comparingByValue().reversed()",
          "The three IDs it returns are the right ones on every input tried",
          "As fast as the reference: 0.44 ms on the real input, 1.5 ms on 20,000 IDs",
        ],
        cons: [
          "Stops one step short: it returns the three entries, and the product the puzzle asks for is never computed",
          ".collect(Collectors.toList()) where Java 16+ just has .toList()",
        ],
      },
      Reference: {
        approach:
          "Counts the whitespace-separated IDs in a Map with (get(id) ?? 0) + 1; mostCommonFirst sorts a single copy of the entries by count, and productOfIds multiplies the IDs of the first three.",
        scores: { correctness: 10, readability: 10, performance: 10, idiomatic: 10 },
        timeMs: 0.5,
        scaledMs: 2.1,
        pros: [
          "Three small named helpers, each saying one step of the puzzle",
          "Only one copy of the entries is made to sort them",
          "Counting with (get(id) ?? 0) + 1: one line, no assertion",
        ],
        cons: [],
      },
    },
  },
  2: {
    problem: "Same list, but now take the three IDs that appear least often and multiply them together.",
    scaledInput: "20,000 IDs",
    solutions: {
      Aleix: {
        approach: "A copy of part 1 with the sort flipped to ascending: count, sort by count, take the three rarest, multiply.",
        scores: { correctness: 10, readability: 8, performance: 10, idiomatic: 7 },
        timeMs: 0.4,
        scaledMs: 2,
        pros: ["Right on the real input, the example and generated lists", "Readable, like part 1", "Single pass to count, one sort"],
        cons: [
          "Same long one-line chain as part 1",
          "Same four-line if (!current) … else … as part 1",
          "Same needless copy (toArray then toSorted) and inferred annotations as part 1",
        ],
      },
      Arnau: {
        approach: "Part 1 with the comparator flipped: count with forEach, sort the entries ascending into a new Map, multiply the first three.",
        scores: { correctness: 10, readability: 6, performance: 10, idiomatic: 6 },
        timeMs: 0.41,
        scaledMs: 1.7,
        pros: ["Right on the real input, the example and generated lists", "Minimal change from part 1"],
        cons: [
          "Same names and triple spread expression as part 1",
          "Same var, has/get!/set and five copies of the entries as part 1",
        ],
      },
      Joel: {
        language: "java",
        approach: "The same stream as part 1 with the comparator not reversed: the three least common IDs, returned for the caller to multiply.",
        scores: { correctness: 6, readability: 9, performance: 10, idiomatic: 9 },
        timeMs: 0.4,
        scaledMs: 1.6,
        pros: ["Same clean stream pipeline as part 1", "The three IDs it returns are the right ones on every input tried"],
        cons: [
          "Returns the entries; the product the puzzle asks for is never computed",
          ".collect(Collectors.toList()) where Java 16+ just has .toList()",
        ],
      },
      Reference: {
        approach: "Part 1 with the sort turned round: counts the IDs, leastCommonFirst sorts the entries by count ascending, and productOfIds multiplies the first three.",
        scores: { correctness: 10, readability: 10, performance: 10, idiomatic: 10 },
        timeMs: 0.45,
        scaledMs: 1.9,
        pros: [
          "Stands on its own: the same small helpers as part 1, with the sort said in its name",
          "One copy of the entries, sorted in place",
        ],
        cons: [],
      },
    },
  },
});
