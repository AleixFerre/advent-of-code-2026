import { defineReview } from "../../domain/review";

// Graded blind: the reviewer saw every file under a letter, the reference's too.
export default defineReview({
  1: {
    problem:
      "The map is a grid of trees (#) and empty ground (.). Count every square, of any size, whose sides run along the grid and whose four corners are all trees.",
    scaledInput: "a 400×400 grid",
    solutions: {
      Aleix: {
        approach:
          'Takes every tree as a top-left corner and tries every size; small isPoint and makesSquare helpers check the other three corners, with ?. turning out-of-grid cells into "no tree".',
        scores: { correctness: 10, performance: 7, readability: 9, idiomatic: 10 },
        timeMs: 1.7,
        scaledMs: 33,
        pros: [
          "Right on every input, including a 141×141 grid full of trees on its border (1), a square on the four map corners (1) and a full 60×60 grid (70210).",
          "`makesSquare(table, i, j, size)` names the one check that matters, so the triple loop reads as the statement.",
          "`table[row]?.[col] === '#'` makes every off-map corner false, so the loops need no bounds arithmetic.",
        ],
        cons: ["`isPoint` says 'point' where it means 'is a tree'; `isTree` would say what it checks."],
      },
      Arnau: {
        approach:
          "Splits the map into a 2D array, takes every tree as a top-left corner and tries every size that still fits in the grid, checking the other three corners inline.",
        scores: { correctness: 10, performance: 8, readability: 7, idiomatic: 6 },
        timeMs: 0.82,
        scaledMs: 12,
        pros: [
          "Right on every input, including the four map corners (1), a full border (1) and a full 60×60 grid (70210).",
          "The loop bound `n < x - i && n < y - j` stops each side exactly at the map's edge, so no check reads off the grid.",
        ],
        cons: [
          "The comment `//count trees` sits on a check that counts squares, not trees, and single letters carry the meaning: `x` is the row count and `y` the width (the reverse of the usual x/y), with `n` and `res`; `rows`, `cols`, `side`, `squares` would say it.",
          "`var res = 0` where `let` is meant.",
          "`trees[i][j] == '#'` uses `==` instead of `===`.",
          "`const file: String` uses the wrapper type `String` instead of `string`.",
          "`file.split('\\n').map(a => a.split(''))` copies every line into a character array; `lines[i][j]` already indexes a string.",
        ],
      },
      Joel: {
        language: "java",
        approach:
          "Reads the file into a char[][] (readGridFromFile), guards against an empty file, then takes every # as the top-left corner and tries every size that fits (maxDist), checking the other three corners.",
        scores: { correctness: 10, performance: 10, readability: 9, idiomatic: 8 },
        timeMs: 0.54,
        scaledMs: 4.6,
        pros: [
          "Right on every input, including the four map corners (1), a full border (1) and a full 60×60 grid (70210); the Java itself gives the same answers as its port.",
          "`maxDist = Math.min(rows - r, cols - c)` keeps every corner inside the grid with one bound.",
          "`countCornerSquares` and `readGridFromFile` split reading from counting cleanly.",
        ],
        cons: [
          "The corner comments are wrong: `grid[r][c + k]` is labelled `// top-left`, but it is the top-right corner (`grid[r][c]` is the top-left).",
          "`readGridFromFile` returns `null` for an empty file, forcing the `grid == null` check in `main`; an empty array would do.",
          "`new char[rows][cols]` allocates every row only to throw it away in the loop; `lines.stream().map(String::toCharArray).toArray(char[][]::new)` builds the grid in one call.",
        ],
      },
      Reference: {
        approach:
          "Groups the trees by column with Map.groupBy; for each tree A, every tree B below it in its column fixes the side, so only the two corners to their right are left to check.",
        scores: { correctness: 10, performance: 10, readability: 10, idiomatic: 10 },
        timeMs: 0.52,
        scaledMs: 3.9,
        pros: [
          "Right on every input, including the four map corners (1), a full border (1), a full 60×60 grid (70210) and a dense 141×141 grid (63035).",
          "Only pairs of trees in the same column are tried, so empty cells are never visited: 0.52 ms on the real input.",
          "The block comment says why a square is found once (its top-left A and the tree B below it), and the `break` is explained: later B's in a column are lower, so they are off the edge too.",
          "`Map.groupBy(forest.trees, (tree) => tree.col)` builds the columns in one call.",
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
        scores: { correctness: 10, performance: 3, readability: 7, idiomatic: 10 },
        timeMs: 473,
        scaledMs: 39000,
        pros: [
          "Right on every input, including a square tilted to touch all four edges (1), a diamond on the edge midpoints (1), a full 60×60 grid (1079700) and a dense 141×141 grid (2264177).",
          "Letting `rotation` run over `[-size, size)` picks exactly one of a square's four sides, so each square is counted once without dividing.",
          "`makesSquare` keeps the corner arithmetic in one place, and `?.` makes off-map corners false.",
        ],
        cons: [
          "`rotation` is not an angle but the row offset of the side; `rowStep` or a comment would say what it is.",
          "Nothing says why `rotation` from `-size` to `size - 1` counts every square exactly once, which is the hard part of the file.",
          "Same `isPoint` name as part 1, for 'is a tree'.",
          "It tries every size and 2·size offsets for every tree, empty corners included: 473 ms on the real input and 39000 ms on a 400×400 grid.",
        ],
      },
      Arnau: {
        approach:
          "Takes every tree as the top corner and tries side vectors (m, n) with m ≥ 0 and n ≥ 1, so each square is counted once, with bounds that keep all four corners inside the grid.",
        scores: { correctness: 10, performance: 9, readability: 5, idiomatic: 6 },
        timeMs: 9.6,
        scaledMs: 607,
        pros: [
          "Right on every input, including a square tilted to touch all four edges (1), a diamond on the edge midpoints (1), a full 60×60 grid (1079700) and a dense 141×141 grid (2264177).",
          "Taking (i, j) as the top corner with tilt `m >= 0` counts each square once, and the loop bounds keep every corner on the map with no extra checks: 9.6 ms on the real input.",
        ],
        cons: [
          "Same `//count trees` comment as part 1, on a check that counts squares.",
          "Single letters carry the meaning: `x` rows, `y` width, `n` side, `m` tilt, `res` the answer.",
          "The bound `m <= j && m < x - i && m < x - i - n` is dense and its middle clause is implied by the last; nothing says which corner each clause keeps on the map.",
          "Nothing says why the top corner with `m >= 0` finds each square exactly once, which is the hard part.",
          "Same `var res`, `==`, `const file: String` and `split('\\n').map(a => a.split(''))` as part 1 (4 habits).",
        ],
      },
      Joel: {
        language: "java",
        approach:
          "Puts the trees in a list and a HashSet of Points, then for every ordered pair (A, B) turns AB by 90° to get C and D and looks them up in the set. Every square is found 4 times, once per side, so it returns count / 4.",
        scores: { correctness: 10, performance: 6, readability: 10, idiomatic: 6 },
        timeMs: 70,
        scaledMs: 6600,
        pros: [
          "Right on every input, including a square tilted to touch all four edges (1), a diamond on the edge midpoints (1), a full 60×60 grid (1079700) and a dense 141×141 grid (2264177); the Java itself gives the same answers as its port.",
          "The comment derives C and D from the 90° turn `(dr, dc) -> (-dc, dr)`, which is exactly the hard part.",
          "The closing comment explains the `count / 4`, naming the four pairs that find the same square.",
        ],
        cons: [
          "`Point` is a hand-written class with its own `equals` and `hashCode`; `record Point(int r, int c)` gives all three.",
          "`hashCode` calls `Objects.hash(r, c)`, boxing both ints on every `treeSet.contains` in the all-pairs loop: 70 ms on the real input.",
          "Same `return null` from `readGridFromFile` as part 1, here with no null check in `main`.",
          "Same `new char[rows][cols]` thrown away row by row as part 1; `lines.stream().map(String::toCharArray).toArray(char[][]::new)` does it in one call.",
        ],
      },
      Reference: {
        approach:
          "Finds each square once, from its top corner A and the neighbour B lower down and not to its right; turning AB by 90° gives C and D. With the trees in reading order, A's loop stops once D falls off the right edge.",
        scores: { correctness: 10, performance: 10, readability: 10, idiomatic: 10 },
        timeMs: 5.7,
        scaledMs: 301,
        pros: [
          "Right on every input, including a square tilted to touch all four edges (1), a diamond on the edge midpoints (1), a full 60×60 grid (1079700) and a dense 141×141 grid (2264177).",
          "Choosing A as the top corner and B lower and not to its right finds each square exactly once, so there is no dividing by 4.",
          "The block comment explains both the choice of A and B and why the `break` is safe: later B's are no higher, so D never comes back onto the map.",
          "The `break` on `a.col + dr >= cols` cuts the pair loop short: 5.7 ms on the real input.",
        ],
        cons: [],
      },
    },
  },
});
