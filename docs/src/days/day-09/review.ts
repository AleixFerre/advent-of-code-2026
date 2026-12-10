import { defineReview } from "../../domain/review";

// Graded blind: the reviewer saw every file under a letter, the reference's too.
export default defineReview({
  1: {
    problem:
      "A grid of traces (| - F 7 L J), obstructions (#) and damaged traces (.): every trace links exactly two sides. Deduce every damaged trace whose shape is forced by its known neighbours, again and again, then add up each known trace's print time times its position factor (1 + row + 1000 × column).",
    scaledInput: "a 444×442 board (10× the real cells), with the same mix of obstructions, damage and tiles",
    solutions: {
      Arnau: {
        approach:
          "Strips the newlines, maps each character to a 4-bit Connections mask (N=8, E=4, S=2, W=1; '#' is -1, '.' is 0) and runs setCandidate on every tile. setCandidate reads the neighbours with lookAround, turns each into link (1), unknown (0) or block (-1) with blockOrConnect, checks isCandidate (two links or two blocks), builds the mask in candidateBinarization and then recurses into findNeighbours. The total is a reduce over printTimeValue, (1 + x + 1000 × y) × Values[mask].",
        scores: { correctness: 10, performance: 7, readability: 6, idiomatic: 9 },
        timeMs: 7.26,
        scaledMs: 75.4,
        pros: [
          "Right on all 7 inputs (real 7968858132, scaled 245399557949) and on 21,500 generated loop boards (2×2 to 300×300, non-square, obstructions on edges and corners) checked against a brute-force fixpoint.",
          "Recursing from setCandidate into the neighbours settles up and left cascades in one scan; the recursion stays shallow (at most 58 deep on the 444×442 board).",
          "The rule is split into named steps: lookAround, blocksAndConnects, isCandidate, candidateBinarization.",
        ],
        cons: [
          "7.26 ms on the real input and 75.4 ms on the 444×442 board: every check allocates new arrays (lookAround, blocksAndConnects, findNeighbours) and each deduction scans `Object.values(Connections)`.",
          "findNeighbours checks the wrong bounds: `if(x!==length)` guards `pos+1` (a column step) and `if(y!==width)` can never be false. It only works because out-of-range and wrapped indexes do no harm; `y!==width-1` and `x!==length` say what is meant.",
          "x holds the row and y the column, the reverse of the usual reading, and a leftover `//console.log` and an unused `type Value` add noise.",
          "candidateBinarization adds four nested ternaries bit by bit without saying why the two-blocks case keeps the non-blocked sides.",
          "`[...input].map(a => Connections[…])` copies the string into an array and then maps it; `Array.from(input, a => …)` does both in one call.",
        ],
      },
      Reference: {
        approach:
          "parseBoard reads the grid into a Uint8Array framed by a ring of OBSTRUCTION tiles, each trace stored as the bitmask of the sides it links (UP/RIGHT/DOWN/LEFT, UNKNOWN = 0). repairBoard pushes every UNKNOWN tile on a `pending` work stack; deduceShape builds the `linked` and `blocked` side masks from the four neighbours and returns the shape when two sides link or two are blocked; each settled tile pushes its still-unknown neighbours back on the stack. totalPrintTime sums PRINT_TIME[tile] × (1 + row + 1000 × col).",
        scores: { correctness: 10, performance: 10, readability: 10, idiomatic: 10 },
        timeMs: 1.18,
        scaledMs: 9.61,
        pros: [
          "Right on all 7 inputs (real 7968858132, scaled 245399557949) and on 21,500 generated loop boards (2×2 to 300×300, non-square, obstructions on edges and corners) checked against a brute-force fixpoint.",
          "The `pending` work stack re-examines only the neighbours of a tile that just settled, so cascades running up or left need no extra passes: 1.18 ms on the real input, 9.61 ms on the 444×442 board.",
          "The ring of OBSTRUCTION tiles around the board removes every edge check from deduceShape.",
          "The header comment explains why only fully known tiles can inform a neighbour, which is what makes the flood correct.",
        ],
        cons: [],
      },
    },
  },
  2: {
    problem:
      "Repair every damaged trace so that all the traces form one closed loop, and add up the whole board's print time. No one sent code for it, so it counts as a 0 for every member.",
    solutions: {},
  },
});
