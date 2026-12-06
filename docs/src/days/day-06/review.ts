import { defineReview } from "../../domain/review";

// Graded blind: the reviewer saw every file under a letter, the reference's too.
export default defineReview({
  1: {
    problem:
      "The input lists, for some lights, the lights they are wired to: together the wires make a square grid (odd side) whose IDs are scrambled. Find the ID of the light in the exact middle of the grid.",
    scaledInput: "a 131×131 grid (17,161 lights, 16,023 lines)",
    solutions: {
      Aleix: {
        approach:
          "Builds a Map<number, Set<number>> of links in both directions with addOrCreateConnection. Then, while more than one light is left, it collects every light with fewer than four links (edgeLights) and removes each one with removeLight, peeling the grid one ring at a time. It prints the last light left.",
        scores: { correctness: 10, performance: 7, readability: 8, idiomatic: 8 },
        timeMs: 2.14,
        scaledMs: 29.8,
        pros: [
          "Peeling off every light with fewer than four links until one remains is a short idea that needs no geometry.",
          "Right on real (1009), both examples, the generated inputs and 16 of my own grids from side 3 to 131, including IDs up to 10^15.",
        ],
        cons: [
          "29.8 ms on the 131×131 grid: building the Map of Sets from split arrays takes about 13 ms, and each of the 65 peeling rounds rescans every light left, so the work grows with side³.",
          "`removeLight(map, lightIndex)` is given a light's ID, not an index, and its neighbours are called `backwardLinks`.",
          "has/get/set: `if (!map.has(key)) map.set(key, new Set());` then `map.get(key)!.add(value)`, where one `get(key) ?? …` lookup would do.",
          "Needless copies: `.split('\\n').map(l => l.split('-'))` builds an array of arrays only to loop over it, and `lights.keys().toArray()[0]` copies the keys to read one (`lights.keys().next().value`).",
        ],
      },
      Arnau: {
        approach:
          "Builds a Map<number, number[]> of links in both directions, reading each line with a regex match. `step` moves diagonally inwards from a corner: the two neighbours not in farSides (nearSides) share exactly one more neighbour, the next corner, and nearSides becomes the next farSides. Starting from the first light with two links, (side-1)/2 steps reach the middle.",
        scores: { correctness: 10, performance: 8, readability: 7, idiomatic: 7 },
        timeMs: 1.14,
        scaledMs: 11.4,
        pros: [
          "The diagonal walk from a corner reaches the middle in (side-1)/2 steps, each defined only by shared neighbours.",
          "Right on real (1009), both examples, the generated inputs and 16 of my own grids from side 3 to 131, including IDs up to 10^15.",
          "The assumptions it relies on (a perfect square, no wire listed twice) are stated at the top.",
        ],
        cons: [
          "11.4 ms on the 131×131 grid, and about 10 ms of that is reading the manual: a regex match per line plus two Map lookups per link. The walk itself is only 65 steps.",
          "The walk's state is a tuple read as `nextCorner[0]` and `nextCorner[1]`, with -1 sentinels (`?? -1`, `[-1, []]`) that are never checked, and the comment calls the grid a 'cube'.",
          "has/get/set: `if (!connections.has(mainLight)) connections.set(...); else connections.get(mainLight)!.push(...)`, where one `get(...) ?? …` lookup would do.",
          "`a!=corner` uses != instead of !==.",
          "Needless copy: `[...connections].find(a => a[1].length === 2)` spreads the whole Map to read one entry.",
        ],
      },
      Reference: {
        approach:
          "readWiring parses the manual char by char, gives each ID a dense index through an open-addressing table over Int32Arrays and stores up to four neighbours per light (SLOTS). With half = (side-1)/2 it starts at a light with degree 2 (a corner), uses walkStraight to go half lights along the border (straightAhead picks the neighbour that does not close a square with prev), turns to the neighbour with four wires (neighborWithDegree) and walks half lights straight again to reach the middle.",
        scores: { correctness: 8, performance: 10, readability: 9, idiomatic: 10 },
        timeMs: 0.51,
        scaledMs: 3.71,
        pros: [
          "Right on real (1009), both examples, the generated inputs and 16 of my own grids from side 3 to 131, with shuffled lines and IDs.",
          "Only O(side) steps after reading the manual: 0.51 ms on the real input and 3.71 ms on the 131×131 grid.",
          "The header comment explains the two facts the walk relies on: corners have two wires, and the light straight ahead shares no neighbour with prev.",
        ],
        cons: [
          "Crashes with 'The wiring is not a grid' once an ID passes 2,147,483,647 (3×3 grid with 12-digit IDs, 41×41 grid with IDs up to 3e9): `keys` is an Int32Array, so a stored ID never equals the one looked up and repeat IDs get a new index. A Float64Array or a Map for the keys would fix it.",
          "Neighbour loops are written out as slot arithmetic, `for (let slot = a * SLOTS; slot < a * SLOTS + degree[a]; slot++)`, four times; a small neighboursOf helper would say it once.",
        ],
      },
    },
  },
  2: {
    problem:
      "Same wiring, but now the grid must be placed on the plane so that lights 1, 2 and 3 land on given coordinates (47,30), (29,59) and (56,35), after any rotation or flip. Give the coordinates of light 2026.",
    scaledInput: "the same 131×131 grid, with lights 1, 2 and 3 placed to fit the anchors",
    solutions: {
      Aleix: {
        approach:
          "Builds the same Map<number, Set<number>> as part 1. buildGrid puts a corner at the top left, walks the first row along neighbours with fewer than four links, then fills each cell below as the only unplaced neighbour of the cell above. findPosition scans the grid for lights 1, 2, 3 and 2026 and prints their four positions. The comment says the rest (fitting the orientation and computing the coordinates) was done by hand: in his notebook, k = (B'−A')/(B−A) on each axis and D' = A' − (A−D)·k. On the real input his grid isn't turned, so k = 1 on both axes and D' = 32,40; on a grid that comes out transposed, the per-axis ratio isn't ±1 and that formula doesn't fit.",
        scores: { correctness: 5, performance: 8, readability: 8, idiomatic: 8 },
        timeMs: 1.78,
        scaledMs: 21.1,
        pros: [
          "buildGrid lays out the whole grid correctly: finishing by hand from its four printed positions gives 32,40 on real and the right answer on all 24 of my grids, negative answers included.",
          "The comments in buildGrid say why each next light is the right one (the only border neighbour left, the only unplaced neighbour below).",
        ],
        cons: [
          "Stops before the answer: it prints the grid positions of lights 1, 2, 3 and 2026 (`[ 27, 4 ] [ 9, 33 ] [ 36, 9 ] [ 12, 14 ]` on real) and never finds the rotation or flip that fits the anchors or computes 2026's coordinates.",
          "21.1 ms on the 131×131 grid: about 13 ms of it builds the Map of Sets from split arrays, and filling the grid does a Set lookup for every neighbour.",
          "`startingEdge` holds the corner's Map entry and is read as `startingEdge[0]` and `startingEdge[1]`; the input lines are also read by index (`line[0]`, `line[1]`).",
          "has/get/set: `if (!map.has(key)) map.set(key, new Set());` then `map.get(key)!.add(value)`, where one `get(key) ?? …` lookup would do.",
          "Needless copies: `.split('\\n').map(l => l.split('-'))`, and `.filter(l => l[1].size === 2).toArray()[0]` builds an array to read one entry where `.find` would stop at the first.",
        ],
      },
      Arnau: {
        approach:
          "Builds the same Map<number, number[]> as part 1. It runs a ring-by-ring BFS from light 2026 (auxiliarCenter), giving each light a two-number displacement with the 'diamond' update rule. Each time it reaches a reference light (1, 2 or 3), the 8 sign and swap images of that displacement around the anchor become candidate positions for 2026, kept in a Set as x*cordenatecompresor+y and intersected with the earlier candidates. When one candidate is left, it decodes and prints it.",
        scores: { correctness: 8, performance: 8, readability: 5, idiomatic: 7 },
        timeMs: 1.46,
        scaledMs: 13.5,
        pros: [
          "Right on real (32 40), sample-2, the generated inputs and the 20 of my 24 grids where both coordinates of the answer have the same sign: 2026 on corners, on the border and in the centre, all 8 orientations, IDs up to 10^12.",
          "Intersecting each anchor's 8 candidate positions finds the orientation without laying out the grid.",
        ],
        cons: [
          "Wrong when the answer's coordinates have different signs, which a larger grid allows. On 131×131 grids it prints -73 -201 for -74,30 and -49 -146 for -50,85, because decoding `x*cordenatecompresor+y` with Math.trunc breaks once y and x differ in sign. A string key like `${x},${y}` avoids it.",
          "13.5 ms on the 131×131 grid: about 10 ms is reading the manual (a regex match per line plus Map lookups), and the rest is a BFS that visits up to every light.",
          "The update with `computedLightPos[0]-2 === fatherLightPos[0]` is the hard part, but the 'clever formula' comment never says what the two numbers in a displacement mean.",
          "The '+100 buffer' comment on cordenatecompresor suggests any coordinates are safe, but the buffer does not cover negative ones, the case that breaks it.",
          "Idiomatic: has/get/set (`if (!connections.has(mainLight)) … else connections.get(mainLight)!.push(...)`); a needless `computedLightPos![0]` after `if(!computedLightPos)` has already narrowed it; `[...finalCandidates][0]` spreads the Set twice to read one entry.",
        ],
      },
      Reference: {
        approach:
          "readWiring as in part 1, plus indexOf. walkBorder numbers the border lights once around from a corner, and borderCell turns a number into a cell. `locate` places an inner light by going straight (straightAhead) to the border and counting the steps. The three anchors are located in this frame, and SYMMETRIES.find picks the one rotation or reflection that maps the offsets 1→2 and 1→3 onto the anchors' offsets. Applied to the target's offset from light 1, that symmetry gives the answer.",
        scores: { correctness: 8, performance: 10, readability: 9, idiomatic: 10 },
        timeMs: 0.58,
        scaledMs: 3.65,
        pros: [
          "Right on real (32,40), sample-2, the generated inputs and all 24 of my grids: all 8 orientations, sides 31 to 131, light 2026 on every corner, on the border and in the centre, and negative answers such as -74,30 and -50,85.",
          "Fits the symmetry by checking both anchor offsets, so exactly one of the 8 matches, and it places only the four lights it needs: 0.58 ms on real, 3.65 ms on the 131×131 grid.",
          "Comments explain the hard steps: why the border can be walked by wire count, and how a straight walk from an inner light gives its distance from the border.",
        ],
        cons: [
          "Same Int32Array key table as part 1: it crashes once an ID passes 2,147,483,647 (41×41 grids with IDs up to 3e9 and 1e12, where the answers were 32,40 and 16,67).",
          "Neighbour loops are written out as slot arithmetic (`for (let slot = a * SLOTS; slot < a * SLOTS + degree[a]; slot++)`) again and again instead of a neighboursOf helper.",
        ],
      },
    },
  },
});
