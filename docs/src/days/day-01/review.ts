import { defineReview } from "../../domain/review";

// Graded blind: the reviewer saw every file under a letter, the reference's too.
export default defineReview({
  1: {
    problem:
      "The input is a list of ID numbers, one per line. Count how many times each ID appears, take the three IDs that appear most often and multiply them together.",
    scaledInput: "20,000 IDs",
    solutions: {
      Aleix: {
        approach:
          "Parses every line as a number, counts them in a Map with a for…of loop, sorts the entries by count (descending) with toSorted, keeps the first three and multiplies them with reduce.",
        scores: { correctness: 10, performance: 10, readability: 8, idiomatic: 7 },
        timeMs: 0.44,
        scaledMs: 1.8,
        pros: [
          "Right on real (273992372), sample (252), all five generated inputs, and a three-way tie inside the top three (30000000)",
          "frequencies is a clear name for the count map",
          "Sort, slice(0, 3), map to ID and reduce make the top-three product one pipeline",
        ],
        cons: [
          "arrayEntries holds the three IDs after .map(e => e[0]), not entries: the name says the wrong thing",
          "Line 18 chains entries().toArray().toSorted().slice().map() on one line; splitting the sort from the pick would read easier",
          "if (!current) set(num, 1) else set(num, current + 1), where set(num, (frequencies.get(num) ?? 0) + 1) says it in one line",
          "const allList: number[] annotates what .map(Number) already infers",
          "Needless copies: split then map(Number) builds two arrays, and toSorted copies an array toArray() just made (sort would do)",
        ],
      },
      Arnau: {
        approach:
          "Counts the IDs into a Map with forEach and has/get/set, copies the entries into a new Map sorted by count (descending), then reads entries 0, 1 and 2 to multiply them.",
        scores: { correctness: 10, performance: 10, readability: 6, idiomatic: 6 },
        timeMs: 0.48,
        scaledMs: 1.7,
        pros: [
          "Right on real (273992372), sample (252), all five generated inputs, and a three-way tie inside the top three (30000000)",
          "Sorting the count entries by b[1] - a[1] puts the most frequent first in one step",
        ],
        cons: [
          "Names don't say what they hold: resArr and resArrSorted are Maps of counts, b is an ID, arr and res are generic",
          "The product repeats [...resArrSorted.entries()].at(i)?.[0]! three times, where slice(0, 3) and a reduce would say it once; rebuilding a Map just to read it back in order adds a step",
          "var for arr, b and res instead of const",
          "Needless ! : resArr.get(b)! and .at(0)?.[0]! (an optional chain then forced non-null)",
          "has/get/set where resArr.set(b, (resArr.get(b) ?? 0) + 1) says it in one call",
          "Needless copies: [...resArrSorted.entries()] spread three times to read one entry each",
        ],
      },
      Joel: {
        language: "java",
        approach:
          "findTopThreeIds streams the file's lines, drops the blank ones and counts them with Collectors.groupingBy(identity, counting()), then streams the entries sorted by count in reverse and returns the first three; main parses their keys with mapToLong(Long.parseLong) and multiplies them with reduce.",
        scores: { correctness: 10, performance: 10, readability: 10, idiomatic: 9 },
        timeMs: 0.46,
        scaledMs: 1.6,
        pros: [
          "Right on real (273992372), sample (252), all five generated inputs, and a three-way tie inside the top three (200/300/500 at 3 each gives 30000000)",
          "Counting is one collector: Collectors.groupingBy(Function.identity(), Collectors.counting())",
          'Map.Entry.comparingByValue().reversed() with limit(3) says "three most frequent" directly',
          "Product is taken as long through mapToLong(...).reduce(1L, ...), so 999*998*997 = 994010994 is safe",
        ],
        cons: ["Collectors.toList() where Java 16+ .toList() does the same"],
      },
      Reference: {
        approach:
          "Counts the whitespace-separated IDs in a Map with (get(id) ?? 0) + 1; mostCommonFirst sorts a single copy of the entries by count, and productOfIds multiplies the IDs of the first three.",
        scores: { correctness: 10, performance: 10, readability: 10, idiomatic: 10 },
        timeMs: 0.5,
        scaledMs: 2.1,
        pros: [
          "Right on real (273992372), sample (252), all five generated inputs, and a three-way tie inside the top three (30000000)",
          "Three small named steps (countIds, mostCommonFirst, productOfIds) and solve reads like the statement",
          "Labelled tuple type [id: number, count: number] tells what each pair holds",
          "counts.set(id, (counts.get(id) ?? 0) + 1) counts in one line",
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
        scores: { correctness: 10, performance: 10, readability: 8, idiomatic: 7 },
        timeMs: 0.4,
        scaledMs: 2,
        pros: [
          "Right on real (100606968), sample (540), all five generated inputs, and a three-way tie inside the bottom three (8205786)",
          "frequencies is a clear name for the count map",
          "Sort ascending, slice(0, 3), map to ID and reduce make the bottom-three product one pipeline",
        ],
        cons: [
          "arrayEntries holds the three IDs after .map(e => e[0]), not entries: the name says the wrong thing",
          "Line 18 chains entries().toArray().toSorted().slice().map() on one line; splitting the sort from the pick would read easier",
          "if (!current) set(num, 1) else set(num, current + 1), where set(num, (frequencies.get(num) ?? 0) + 1) says it in one line",
          "const allList: number[] annotates what .map(Number) already infers",
          "Needless copies: split then map(Number) builds two arrays, and toSorted copies an array toArray() just made (sort would do)",
        ],
      },
      Arnau: {
        approach:
          "Part 1 with the comparator flipped: count with forEach, sort the entries ascending into a new Map, multiply the first three.",
        scores: { correctness: 10, performance: 10, readability: 6, idiomatic: 6 },
        timeMs: 0.41,
        scaledMs: 1.7,
        pros: [
          "Right on real (100606968), sample (540), all five generated inputs, and a three-way tie inside the bottom three (8205786)",
          "Sorting the count entries by a[1] - b[1] puts the least frequent first in one step",
        ],
        cons: [
          "Names don't say what they hold: resArr and resArrSorted are Maps of counts, b is an ID, arr and res are generic",
          "The product repeats [...resArrSorted.entries()].at(i)?.[0]! three times, where slice(0, 3) and a reduce would say it once; rebuilding a Map just to read it back in order adds a step",
          "var for arr, b and res instead of const",
          "Needless ! : resArr.get(b)! and .at(0)?.[0]! (an optional chain then forced non-null)",
          "has/get/set where resArr.set(b, (resArr.get(b) ?? 0) + 1) says it in one call",
          "Needless copies: [...resArrSorted.entries()] spread three times to read one entry each",
        ],
      },
      Joel: {
        language: "java",
        approach:
          "The same stream as part 1 with the comparator not reversed: findLeastThreeIds returns the three least common IDs, and main multiplies them into IdsMultiplied.",
        scores: { correctness: 10, performance: 10, readability: 10, idiomatic: 9 },
        timeMs: 0.47,
        scaledMs: 1.9,
        pros: [
          "Right on real (100606968), sample (540), all five generated inputs, and a three-way tie inside the bottom three (111/222/333 once each gives 8205786)",
          "Counting is one collector: Collectors.groupingBy(Function.identity(), Collectors.counting())",
          'Map.Entry.comparingByValue() with limit(3) says "three least frequent" directly',
          "Product taken as long through mapToLong(...).reduce(1L, ...)",
        ],
        cons: ["Collectors.toList() where Java 16+ .toList() does the same"],
      },
      Reference: {
        approach:
          "Part 1 with the sort turned round: counts the IDs, leastCommonFirst sorts the entries by count ascending, and productOfIds multiplies the first three.",
        scores: { correctness: 10, performance: 10, readability: 10, idiomatic: 10 },
        timeMs: 0.45,
        scaledMs: 1.9,
        pros: [
          "Right on real (100606968), sample (540), all five generated inputs, and a three-way tie inside the bottom three (8205786)",
          "Three small named steps (countIds, leastCommonFirst, productOfIds) and solve reads like the statement",
          "Labelled tuple type [id: number, count: number] tells what each pair holds",
          "counts.set(id, (counts.get(id) ?? 0) + 1) counts in one line",
        ],
        cons: [],
      },
    },
  },
});
