import { defineReview } from "../../domain/review";

export default defineReview({
  1: {
    problem:
      "The map is a grid of trees (#) and empty ground (.). Count every square, of any size, whose sides run along the grid and whose four corners are all trees.",
    scaledInput: "a 400×400 grid",
    solutions: {
      Aleix: {
        approach:
          "Takes every tree as a top-left corner and tries every size; small isPoint and makesSquare helpers check the other three corners, with ?. turning out-of-grid cells into \"no tree\".",
        scores: { correctness: 10, readability: 9, performance: 7, idiomatic: 9 },
        timeMs: 1.7,
        scaledMs: 33,
        pros: [
          "Right on the real input, the example and generated grids",
          "Reads like the statement thanks to the two named helpers",
          "Safe at the edges without any bounds arithmetic",
        ],
        cons: [
          "Sizes run up to the full row width even near the edge: 1.7 ms against the reference's 0.52 ms, and 33 ms on a 400×400 grid (8.5× the reference)",
          "Return types TypeScript already infers (: boolean on both helpers)",
        ],
      },
      Arnau: {
        approach:
          "Splits the map into a 2D array, takes every tree as a top-left corner and tries every size that still fits in the grid, checking the other three corners inline.",
        scores: { correctness: 10, readability: 6, performance: 8, idiomatic: 6 },
        timeMs: 0.82,
        scaledMs: 12,
        pros: ["Right on the real input, the example and generated grids, rectangular ones included", "Tight bounds: only sizes that fit are tried"],
        cons: [
          "x is the number of rows and y the columns: easy to mix up, and the other names are single letters",
          "The //count trees comment sits on the check that counts squares",
          "Splitting every row into characters costs time: 12 ms on a 400×400 grid, 3.1× the reference",
          "String (the wrapper object) as the file's type, var and == instead of ===",
        ],
      },
      Joel: {
        language: "java",
        approach:
          "Reads the file into a char[][] (readGridFromFile), guards against an empty file, then takes every # as the top-left corner and tries every size that fits (maxDist), checking the other three corners.",
        scores: { correctness: 10, readability: 8, performance: 10, idiomatic: 8 },
        timeMs: 0.54,
        scaledMs: 4.6,
        pros: [
          "Right on the real input, the example and generated grids",
          "Clear structure: reading, counting and printing are separate methods",
          "Tight bounds through maxDist: as fast as the reference here and on a 400×400 grid (4.6 ms against 3.9 ms)",
        ],
        cons: [
          "The corner comments are wrong: the first check, labelled top-left, is the top-right (and \"rigth\")",
          "Returns null for an empty file instead of an empty grid",
          "Allocates new char[rows][cols] and then replaces every row with toCharArray()",
        ],
      },
      Reference: {
        approach:
          "Groups the trees by column with Map.groupBy; for each tree A, every tree B below it in its column fixes the side, so only the two corners to their right are left to check.",
        scores: { correctness: 10, readability: 10, performance: 10, idiomatic: 10 },
        timeMs: 0.52,
        scaledMs: 3.9,
        pros: [
          "Only tries pairs of trees, not every size: the fewest checks of all",
          "Stops each column as soon as the square is too wide for the map, and isTree is safe off it",
        ],
        cons: [],
      },
    },
  },
  2: {
    problem:
      "Count the squares again, now at any rotation: any four trees that sit on the corners of a square count, as long as every corner lands on a grid cell.",
    scaledInput: "a 400×400 grid",
    solutions: {
      Aleix: {
        approach:
          "From every tree, tries a side vector (rotation, size) for every size and every rotation from −size to size − 1, so each square is counted from exactly one of its corners; the part 1 helpers check the other three corners.",
        scores: { correctness: 10, readability: 8, performance: 3, idiomatic: 9 },
        timeMs: 473,
        scaledMs: 39_000,
        pros: [
          "Right on the real input, the example and generated grids",
          "A small, readable step from part 1: one more loop and one more parameter",
          "The rotation range counts each square exactly once, so no dividing by 4",
        ],
        cons: [
          "No bounds pruning: 473 ms on the real input (83× the reference's 5.7 ms) and 39 s on a 400×400 grid (130×)",
          "Why that rotation range counts each square once isn't explained",
          "Same inferred : boolean return types as part 1",
        ],
      },
      Arnau: {
        approach:
          "Takes every tree as the top corner and tries side vectors (m, n) with m ≥ 0 and n ≥ 1, so each square is counted once, with bounds that keep all four corners inside the grid.",
        scores: { correctness: 10, readability: 4, performance: 9, idiomatic: 6 },
        timeMs: 9.6,
        scaledMs: 607,
        pros: [
          "Right on the real input, the example and generated grids",
          "Fastest of the team: 9.6 ms on the real input, 0.6 s on a 400×400 grid where the others take 6.6 and 39 s",
          "Correct bounds, and each square counted exactly once",
        ],
        cons: [
          "Four nested loops with compound conditions and single-letter names: very hard to follow",
          "No comment on why the side vector range covers each square once",
          "m < x − i is redundant next to m < x − i − n",
          "Same String, var and == as part 1",
        ],
      },
      Joel: {
        language: "java",
        approach:
          "Puts the trees in a list and a HashSet of Points, then for every ordered pair (A, B) turns AB by 90° to get C and D and looks them up in the set. Every square is found 4 times, once per side, so it returns count / 4.",
        scores: { correctness: 10, readability: 9, performance: 6, idiomatic: 6 },
        timeMs: 70,
        scaledMs: 6600,
        pros: [
          "Right on the real input, the example and generated grids",
          "The best-explained solution: the comments walk through the 90° rotation and why it divides by 4",
          "Elegant: one rotated vector instead of size × rotation loops",
        ],
        cons: [
          "Tries every ordered pair, 4× the work it needs: 70 ms on the real input (12× the reference) and 6.6 s on a 400×400 grid (22×)",
          "A 20-line Point class with equals and hashCode that record Point(int r, int c) would replace",
          "Objects.hash boxes an array on every lookup, in the hottest loop",
          "Returns null for an empty file, and allocates new char[rows][cols] only to replace its rows",
        ],
      },
      Reference: {
        approach:
          "Finds each square once, from its top corner A and the neighbour B lower down and not to its right; turning AB by 90° gives C and D. With the trees in reading order, A's loop stops once D falls off the right edge.",
        scores: { correctness: 10, readability: 10, performance: 10, idiomatic: 10 },
        timeMs: 5.7,
        scaledMs: 301,
        pros: [
          "Each square counted once, so no dividing by 4, and the comment says why",
          "Fastest on the real input (5.7 ms) and on a 400×400 grid (0.3 s)",
          "Joel's rotated-vector idea with a quarter of the pairs",
        ],
        cons: [],
      },
    },
  },
});
