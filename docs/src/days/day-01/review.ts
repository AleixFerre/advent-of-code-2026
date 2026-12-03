import { defineReview } from "../../domain/review";

export default defineReview({
  1: {
    problem:
      "The input is a list of ID numbers, one per line. Count how many times each ID appears, take the three IDs that appear most often and multiply them together.",
    solutions: {
      Aleix: {
        approach:
          "Parses every line as a number, counts them in a Map with a for…of loop, sorts the entries by count (descending) with toSorted, keeps the first three and multiplies them with reduce.",
        scores: { correctness: 9, readability: 8, performance: 9, idiomatic: 8 },
        timeMs: 0.43,
        pros: [
          "Clear names (frequencies, allList) and explicit types",
          "Single pass to count, one sort: as fast as the reference on the real input",
        ],
        cons: [
          "A blank line becomes ID 0 (Number(\"\") is 0) and gets counted",
          "Copies twice where once would do: entries().toArray() is already a new array, so toSorted copies it again (sort would do), and split then map builds two arrays of the input",
          "if (!current) … else … takes four lines where (get(num) ?? 0) + 1 takes one",
          "The whole sort/slice/map/reduce chain is crammed into one long line",
        ],
      },
      Arnau: {
        approach:
          "Counts the IDs into a Map with forEach and has/get/set, copies the entries into a new Map sorted by count (descending), then reads entries 0, 1 and 2 to multiply them.",
        scores: { correctness: 8, readability: 5, performance: 8, idiomatic: 4 },
        timeMs: 0.41,
        pros: ["Straightforward count-then-sort idea", "Right answer on the real input"],
        cons: [
          "var instead of const/let, and cryptic names (arr, resArr, a, b)",
          "Five copies of the entries: spread to sort, into a new Map, then spread three more times to read one entry each",
          "has, then get with a !, then set: (get(b) ?? 0) + 1 says it in one call",
          "?.[0]! asks for undefined and then asserts it away: fewer than three IDs gives NaN silently",
          "A blank line becomes ID 0 and gets counted",
        ],
      },
      Joel: {
        language: "java",
        approach:
          "Streams the file's lines, drops the blank ones and counts them with Collectors.groupingBy(identity, counting()), then streams the entries sorted by count in reverse and returns the first three; multiplying them is left to the caller.",
        scores: { correctness: 9, readability: 9, performance: 9, idiomatic: 9 },
        timeMs: 0.99,
        pros: [
          "Textbook modern Java: one stream with groupingBy + counting, then comparingByValue().reversed()",
          "try-with-resources closes the file's stream",
          "Skips blank lines, and Files.lines understands Windows line endings: right on every edge case tested",
        ],
        cons: [
          "Stops at the three entries: the multiplication the puzzle asks for isn't part of the method",
          "IDs stay strings, so \"057\" and \"57\" would be counted apart",
          ".collect(Collectors.toList()) where Java 16+ just has .toList()",
        ],
      },
      Reference: {
        approach:
          "Counts the whitespace-separated IDs in a Map with (get(id) ?? 0) + 1; mostCommonFirst sorts a single copy of the entries by count, and productOfIds multiplies the IDs of the first three.",
        scores: { correctness: 10, readability: 10, performance: 10, idiomatic: 10 },
        timeMs: 0.43,
        pros: [
          "Blank lines and Windows line endings can't sneak in an ID 0",
          "Three small named helpers, and only one copy of the entries is made to sort them",
          "IDs are numbers, so \"057\" and \"57\" are the same ID",
        ],
        cons: [],
      },
    },
  },
  2: {
    problem: "Same list, but now take the three IDs that appear least often and multiply them together.",
    solutions: {
      Aleix: {
        approach: "A copy of part 1 with the sort flipped to ascending: count, sort by count, take the three rarest, multiply.",
        scores: { correctness: 7, readability: 8, performance: 9, idiomatic: 8 },
        timeMs: 0.43,
        pros: ["Readable and typed, like part 1", "Single pass to count, one sort"],
        cons: [
          "With a trailing newline the empty line becomes ID 0, which is rare, so the answer is 0 (checked on the example)",
          "Same double copies as part 1: toArray then toSorted, split then map",
          "Same four-line if (!current) … else … as part 1",
        ],
      },
      Arnau: {
        approach: "Part 1 with the comparator flipped: count with forEach, sort the entries ascending into a new Map, multiply the first three.",
        scores: { correctness: 6, readability: 5, performance: 8, idiomatic: 4 },
        timeMs: 0.44,
        pros: ["Minimal change from part 1"],
        cons: [
          "A trailing newline adds ID 0 as one of the rarest, and the answer becomes 0",
          "Same var, naming and non-null assertion issues as part 1",
          "Same five copies of the entries as part 1",
        ],
      },
      Joel: {
        language: "java",
        approach: "The same stream as part 1 with the comparator not reversed: the three least common IDs, returned for the caller to multiply.",
        scores: { correctness: 9, readability: 9, performance: 9, idiomatic: 9 },
        timeMs: 0.9,
        pros: [
          "The only one that still answers right with a trailing newline, and with Windows line endings too",
          "Same clean stream pipeline as part 1",
        ],
        cons: [
          "Returns the entries; the product is left to the caller",
          "IDs stay strings, as in part 1",
          ".collect(Collectors.toList()) where Java 16+ just has .toList()",
        ],
      },
      Reference: {
        approach: "Part 1 with the sort turned round: counts the IDs, leastCommonFirst sorts the entries by count ascending, and productOfIds multiplies the first three.",
        scores: { correctness: 10, readability: 10, performance: 10, idiomatic: 10 },
        timeMs: 0.42,
        pros: [
          "Stands on its own: the same small helpers as part 1, with the sort said in its name",
          "Right with a trailing newline, where a blank ID 0 would be the rarest",
        ],
        cons: [],
      },
    },
  },
});
