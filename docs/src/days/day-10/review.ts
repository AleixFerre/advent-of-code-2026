import { defineReview } from "../../domain/review";

// Graded blind: the reviewer saw every file under a letter, the reference's too.
export default defineReview({
  1: {
    problem:
      "Regions of walled mazes hold robots (@) and shelters (S). One robot moves one step per instruction, and two robots can't share a tile: find each region's fewest instructions to shelter every robot, and multiply the regions' counts.",
    scaledInput: "5 regions of 4 to 24 mazes, 6 to 60 cells a side (11× the real input's characters)",
    solutions: {
      Arnau: {
        approach:
          "solve splits each region into mazes at the columns that are all '#' (splitColumns) and maps tiles to numbers with Maping. solveMaze runs a level-by-level BFS from the shelter at the bottom-right cell, writing the step count into each cell, until the robot cell [1,1] gets a step. It adds the mazes' steps for each region and multiplies the regions.",
        scores: { correctness: 10, performance: 10, readability: 6, idiomatic: 9 },
        timeMs: 0.97,
        scaledMs: 9.14,
        pros: [
          "Right on the real input (37190016000), the example (48384), every generated input and scaled-1 (3256178055004160), and on my own inputs (single-area regions of 7 to 49 cells a side; 30 areas in one region) checked against an exact BFS.",
          "Splitting a region at its all-wall columns turns it into independent single-robot mazes, so each needs only one BFS from the shelter to the robot.",
          "Short: one BFS per maze, and the BFS stops as soon as it reaches the robot cell.",
        ],
        cons: [
          "The robot cell is named exit ([1,1]) and the BFS starts from the shelter, so the names read the walk backwards. The hard-coded corners (robot top-left, shelter bottom-right) are never commented.",
          "The test `neighbourValue !== -1 && (neighbourValue > step || neighbourValue < -1)` works on the Maping codes (-1 wall, -2 robot, -3 path, 0 shelter) without saying so.",
          'Misspelt names (Maping, laverinth), a wall constant that the code next to it ignores (`line[i]!=="#"`), maps shadowed inside its own reduce, and two commented-out debug lines left in.',
          '`.split("").map(s=>Maping[...])` builds a throwaway character array: `Array.from(row, (tile) => Maping[...])` does it in one pass (needless copies).',
        ],
      },
      Reference: {
        approach:
          "solve splits the input into regions and multiplies fewestInstructions as bigints. fewestInstructions flood-fills each connected area that holds a robot (areas), runs a plain BFS from every robot (distancesFrom) ignoring the other robots, builds a robot-by-shelter cost matrix and adds up the least total pairing from cheapestAssignment, a potentials-form Hungarian algorithm.",
        scores: { correctness: 10, performance: 9, readability: 9, idiomatic: 10 },
        timeMs: 1.57,
        scaledMs: 13.2,
        pros: [
          "Right on the real input (37190016000), the example (48384), every generated input and scaled-1 (3256178055004160), and on my own inputs (single-area regions of 7, 9, 17 and 49 cells a side; 30 areas of 7 cells in one region) checked against an exact BFS.",
          "Doesn't rely on where the robot and shelter sit: areas are found by flood fill and any number of robots per area is paired by cheapestAssignment.",
          "The header says why other robots can be ignored (two robots that meet swap roles, so the total stays the same), which is the one claim the BFS depends on.",
          "Clear names (openNeighbors, distancesFrom, rowPotential, previousColumn), and the bigint product is explained in its doc comment.",
        ],
        cons: [
          "distancesFrom allocates and fills an Int32Array the size of the whole region for each robot, so a 12-area region pays for 12 full-grid arrays: 1.57 ms on the real input.",
          "The core of cheapestAssignment (slack, delta and the potential updates) is 50 dense lines with only two short comments, and on these inputs each area only ever pairs one robot with one shelter.",
        ],
      },
    },
  },
  2: {
    problem:
      "Same regions, but each instruction is broadcast to every robot of the region, and each moves if it can. Robots may wait on a shelter but leave it if they can follow an instruction: find each region's fewest instructions to have every robot sheltered at once, and multiply the regions' counts.",
    scaledInput: "6 regions of 2 to 16 mazes, 3 to 64 cells a side (8.5× the real input's characters)",
    solutions: {
      Arnau: {
        approach:
          "solve splits each region into mazes at its all-wall columns (splitColumns). evaluateMaze writes every cell's BFS distance from the bottom-right shelter. solveMultipleMazes runs A* from all robots at [1,1] with a MinPriorityQueue: formatCadidate scores a state as steps plus the largest of the robots' distances, moveInMaze moves each robot unless a wall blocks it, states are keyed with JSON.stringify, and a generated state whose bound is 0 ends the search.",
        scores: { correctness: 10, performance: 6, readability: 5, idiomatic: 7 },
        timeMs: 1421,
        scaledMs: 75741,
        pros: [
          "Right on the real input (695520000), the example (11424), every generated input and scaled-2 (82578290311872), and on 9 of my own regions (single areas of 7 to 49 cells a side, and mixed regions of up to 11 areas) checked against an exact joint BFS.",
          "The largest single-maze distance to the shelter is a valid A* bound, and the robots are kept in their own mazes, so each broadcast is just one move per robot.",
          "Ending on the first generated state whose bound is 0 stays optimal, because the bound never drops by more than one per step.",
        ],
        cons: [
          "The single-maze bound leaves about 257,000 states to pop on the real input, each keyed by JSON.stringify of its positions: 1421 ms on the real input and 75741 ms on the scaled one.",
          "Unused leftovers: `const exit` in evaluateMaze and `const key = stateKey(...)` in the search loop are never read, and two commented-out lines remain.",
          "cost actually holds the A* priority (steps plus bound), dir 0 to 3 maps to left/up/right/down through a nested ternary, and the bound has no comment saying why it is safe. The Maping codes and misspelt names (formatCadidate, Maping) are the same as in part 1.",
          "`visited.has(key) && visited.get(key)! <= state.cost` where `(visited.get(key) ?? Infinity) <= state.cost` says it in one call; `candidates.length!=0` uses != instead of !==.",
          '`.split("").map(s=>Maping[...])` builds a throwaway character array, where `Array.from(row, ...)` does it in one pass (needless copies).',
        ],
      },
      Reference: {
        approach:
          "solve multiplies fewestBroadcasts per region as bigints. Each area with robots becomes a Machine (buildMachine): all its reachable robot layouts under broadcast, a next table per direction, and which layouts are sheltered. Backward BFSes give each machine's distance to sheltered (distancesToSheltered) and each pair's joint distance when the pair table fits under PAIR_TABLE_LIMIT (pairDistancesToSheltered, using the flattened predecessors). aStar then searches the joint state with integer f-buckets, using the largest single or pair distance as the bound.",
        scores: { correctness: 10, performance: 10, readability: 9, idiomatic: 10 },
        timeMs: 88.3,
        scaledMs: 4695,
        pros: [
          "Right on the real input (695520000), the example (11424), every generated input and scaled-2 (82578290311872), and on 9 of my own regions (single areas of 7 to 49 cells a side, and mixes of 4x9, 3x7, 2x17 and 1x49 areas) checked against an exact joint BFS.",
          "Pair bounds make the search almost direct: it pops only about 2,500 states on the real input, 88.3 ms.",
          "The header and the doc comments explain why the bound is valid (each instruction moves each machine by at most one step) and why the first sheltered state popped is optimal.",
          "broadcast handles several robots in one area (front-first order, sorted layouts), so nothing depends on one robot per area.",
        ],
        cons: [
          "predecessors packs the reversed moves into start/states with slot arithmetic (`slot % 4`, `Math.floor(slot / 4)`, a shifted copy called filled). The doc comment gives the layout, but the three loops that build it take some decoding.",
        ],
      },
    },
  },
});
