import { defineReview } from "../../domain/review";

export default defineReview({
  1: {
    problem:
      "The map is a grid of trees (#) and empty ground (.). Count every square, of any size, whose sides run along the grid and whose four corners are all trees.",
    solutions: {
      Aleix: {
        approach:
          "Takes every tree as a top-left corner and tries every size; small isPoint and makesSquare helpers check the other three corners, with ?. turning out-of-grid cells into \"no tree\".",
        scores: { correctness: 10, readability: 9, performance: 7, idiomatic: 8 },
        timeMs: 1.8,
        pros: [
          "Reads like the statement thanks to the two named helpers",
          "Safe at the edges without any bounds arithmetic",
        ],
        cons: [
          "Sizes run up to the full row width even near the edge: 1.8 ms, 4× the reference's 0.45 ms",
          "Visits every cell and every size, where pairing the trees of a column needs far fewer checks",
        ],
      },
      Arnau: {
        approach:
          "Splits the map into a 2D array, takes every tree as a top-left corner and tries every size that still fits in the grid, checking the other three corners inline.",
        scores: { correctness: 10, readability: 6, performance: 8, idiomatic: 5 },
        timeMs: 0.67,
        pros: ["Tight bounds: only sizes that fit are tried", "Right on every test, rectangular grids included"],
        cons: [
          "Splits every row into an array of characters: a second copy of the whole map, when a string can already be indexed",
          "x is the number of rows and y the columns: easy to mix up",
          "Single-letter names, var, == instead of ===",
          "String (the wrapper object) as the file's type",
        ],
      },
      Joel: {
        language: "java",
        approach:
          "Reads the file into a char[][] (readGridFromFile), guards against an empty file, then takes every # as the top-left corner and tries every size that fits (maxDist), checking the other three corners.",
        scores: { correctness: 10, readability: 8, performance: 9, idiomatic: 8 },
        timeMs: 0.9,
        pros: [
          "Clear structure: reading, counting and printing are separate methods",
          "Handles an empty file",
          "Tight bounds through maxDist: only sizes that fit are tried",
        ],
        cons: [
          "The corner comments are off: the first check, labelled top-left, is the top-right (and \"rigth\")",
          "Returns null for an empty file instead of an empty grid",
          "Reads a hard-coded absolute path on his own machine",
        ],
      },
      Reference: {
        approach:
          "Groups the trees by column with Map.groupBy; for each tree A, every tree B below it in its column fixes the side, so only the two corners to their right are left to check.",
        scores: { correctness: 10, readability: 10, performance: 10, idiomatic: 10 },
        timeMs: 0.45,
        pros: [
          "Only tries pairs of trees, not every size: the fewest checks of all",
          "Stops each column as soon as the square is too wide for the map, and isTree is safe off it",
          "Copes with blank lines and Windows line endings",
        ],
        cons: [],
      },
    },
  },
  2: {
    problem:
      "Count the squares again, now at any rotation: any four trees that sit on the corners of a square count, as long as every corner lands on a grid cell.",
    solutions: {
      Aleix: {
        approach:
          "From every tree, tries a side vector (rotation, size) for every size and every rotation from −size to size − 1, so each square is counted from exactly one of its corners; the part 1 helpers check the other three corners.",
        scores: { correctness: 10, readability: 8, performance: 3, idiomatic: 8 },
        timeMs: 481,
        pros: [
          "A small, readable step from part 1: one more loop and one more parameter",
          "The rotation range counts each square exactly once, so no dividing by 4",
        ],
        cons: [
          "No bounds pruning: 481 ms on the real input (the reference takes 5.9 ms, Arnau's 9.8 ms), and 36 s on a 400×400 grid",
          "Why that rotation range counts each square once isn't explained",
        ],
      },
      Arnau: {
        approach:
          "Takes every tree as the top corner and tries side vectors (m, n) with m ≥ 0 and n ≥ 1, so each square is counted once, with bounds that keep all four corners inside the grid.",
        scores: { correctness: 10, readability: 4, performance: 8, idiomatic: 5 },
        timeMs: 9.8,
        pros: ["Fastest of the team on the real input (9.8 ms)", "Correct bounds, and each square counted exactly once"],
        cons: [
          "Four nested loops with compound conditions and single-letter names: very hard to follow",
          "No comment on why the side vector range covers each square once",
          "m < x − i is redundant next to m < x − i − n",
          "Same copy of the map into arrays of characters as part 1",
        ],
      },
      Joel: {
        language: "java",
        approach:
          "Puts the trees in a list and a HashSet of Points, then for every ordered pair (A, B) turns AB by 90° to get C and D and looks them up in the set. Every square is found 4 times, once per side, so it returns count / 4.",
        scores: { correctness: 9, readability: 9, performance: 7, idiomatic: 7 },
        timeMs: 67,
        pros: [
          "The best-explained solution: the comments walk through the 90° rotation and why it divides by 4",
          "Simple and clearly correct: no ranges or bounds to get wrong",
          "Elegant: one rotated vector instead of size × rotation loops",
        ],
        cons: [
          "Tries every ordered pair, 4× the work it needs: 67 ms against 5.9 ms for the reference, which uses the same rotation on a quarter of the pairs, and 5.1 s on a 400×400 grid",
          "Allocates two Points per pair, and Objects.hash boxes an array on every lookup",
          "A 20-line Point class with equals and hashCode that record Point(int r, int c) would replace",
          "No empty-file check here: readGridFromFile's null would crash countAllOrientedSquares",
        ],
      },
      Reference: {
        approach:
          "Finds each square once, from its top corner A and the neighbour B lower down and not to its right; turning AB by 90° gives C and D. With the trees in reading order, A's loop stops once D falls off the right edge.",
        scores: { correctness: 10, readability: 10, performance: 10, idiomatic: 10 },
        timeMs: 5.9,
        pros: [
          "Each square counted once, so no dividing by 4, and the comment says why",
          "Fastest on the real input: 5.9 ms, against 9.8 ms for Arnau's",
          "Joel's rotated-vector idea with a quarter of the pairs",
        ],
        cons: [],
      },
    },
  },
});
