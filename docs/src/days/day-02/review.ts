import { defineReview } from "../../domain/review";

// Graded blind: the reviewer saw every file under a letter, the reference's too.
export default defineReview({
  1: {
    problem:
      "Waypoints repeat forever in the colour order r o y g b v, and the robot starts on a red one. Each letter of the program sends it to the next waypoint of that colour: 1 to 5 steps for another colour, a full 6 for the same colour. Add up the distance of the whole program.",
    scaledInput: "a 50,000-letter program",
    solutions: {
      Aleix: {
        approach:
          "Maps each letter to its index 0–5 and walks the program once; each step is ((next − current + 5) mod 6) + 1, which turns the same colour into 6 instead of 0.",
        scores: { correctness: 10, performance: 9, readability: 9, idiomatic: 8 },
        timeMs: 0.21,
        scaledMs: 2,
        pros: [
          "Right on real (3914), sample (54) and every corner case run: 'v' = 5, 'o' = 1, 'rrrr' = 24, 'bgy' = 14.",
          "One expression gives the 1–6 range, and the comment explains why: shift down by 1, take the modulo, shift back up so the same colour is 6, not 0.",
        ],
        cons: [
          "Annotations TypeScript already infers: `let current: number = 0`, `let sum: number = 0`, `moves: number[]`, `(p: string)`.",
          "`file.split('').map(...)` builds an array of one-letter strings only to map it; `Array.from(file, p => colors[p])` or a for-of over the string skips the copy.",
          "Generic names: `file` holds the program, `amount` the number of colours.",
        ],
      },
      Arnau: {
        approach:
          'Precomputes a "cheatmap" with the distance for all 36 colour pairs, prepends an r for the start, then adds up the distance of every pair of neighbouring letters.',
        scores: { correctness: 10, performance: 8, readability: 6, idiomatic: 7 },
        timeMs: 0.27,
        scaledMs: 4.2,
        pros: [
          "Right on real (3914), sample (54) and every corner case run: 'v' = 5, 'o' = 1, 'rrrr' = 24, 'bgy' = 14.",
          "Prepending 'r' folds the red start into the same pair loop as every other move.",
        ],
        cons: [
          "`var res` and `var i` instead of let.",
          "`const file: String` and `Map<String, number>` use the wrapper type instead of string.",
          "Needless copies: `('r' + file).split('')` only to index letters a string can index itself, and `repeatingString.split('').map(...)`.",
          "Hard to follow: `(a, b)` first names a letter and its index, then two pairs whose `[0]`/`[1]` are read; the distance formula and the 'r' prefix have no comment; `leterValue` is misspelt.",
        ],
      },
      Joel: {
        language: "java",
        approach:
          "Reads the file with Files.readString and trims it, then walks it char by char: indexOf in a List<Character> gives each colour's position and (next − current + 6) % 6 the distance, with 0 turned into a full turn of 6.",
        scores: { correctness: 10, performance: 10, readability: 10, idiomatic: 8 },
        timeMs: 0.21,
        scaledMs: 0.9,
        pros: [
          "Right on real (3914), sample (54) and every corner case run: 'v' = 5, 'o' = 1, 'rrrr' = 24, 'bgy' = 14, 'vrrbbo' = 25.",
          "Names say what each value holds: currentPosIdx, distanceMoved, totalDistanceRobot.",
          "The same-colour rule reads exactly like the statement: `if (distanceMoved == 0) { distanceMoved = sizePattern; }`.",
        ],
        cons: [
          'List<Character> with waypointPatternColors.indexOf(nextChar) boxes a char on every letter of the hot loop; "roygbv".indexOf(nextChar) does it on primitives.',
          "`catch (Exception e)` on top of `catch (IOException e)`: nothing else in the block can throw a checked exception.",
        ],
      },
      Reference: {
        approach:
          "parseProgram turns the program into colour indices (skipping whitespace, rejecting anything else) and stepsBetween gives ((to − from + 5) mod 6) + 1; one loop adds the steps up.",
        scores: { correctness: 10, performance: 9, readability: 10, idiomatic: 10 },
        timeMs: 0.22,
        scaledMs: 2.4,
        pros: [
          "Right on real (3914), sample (54) and every corner case run: 'v' = 5, 'o' = 1, 'rrrr' = 24, 'bgy' = 14, 'gb' = 4.",
          "The rule lives in one named helper, stepsBetween, whose comment states the 1-to-5-or-full-lap range.",
          "The colour order and lap length are named constants (COLOURS, LAP) instead of literals in the formula.",
        ],
        cons: [],
      },
    },
  },
  2: {
    problem:
      "The program may be reordered. Before each move the robot takes, from the letters left, the one that sends it furthest: its own colour (6 steps) first, then the colour just behind it (5), and so on. Find the total distance of that reordered program.",
    scaledInput: "a 50,000-letter program",
    solutions: {
      Aleix: {
        approach:
          "Counts each colour, then visits colours instead of letters: starting at red, use up the current colour (6 steps each) and jump to the farthest colour left; adds the counts × 6 and corrects each jump between colours.",
        scores: { correctness: 7, performance: 9, readability: 7, idiomatic: 7 },
        timeMs: 0.25,
        scaledMs: 3.5,
        pros: [
          "Right on real (6451), sample (91) and red-containing corner cases: 'rrrr' = 24, 'rv' = 11, 'vrrbbo' = 31.",
          "Works on the colour counts, never moving letters around: 3.5 ms on a 50,000-letter program.",
          "findNextOptimum names the greedy choice and checks distances from furthest to nearest.",
        ],
        cons: [
          "Any program without red prints the error and 0: 'v' gives 0 (expected 5), 'bgy' 0 (14), 'oooyyyb' 0 (37). The walk must start from red even when red has no letters; starting with the first present colour and adding its distance from red fixes it.",
          "`const current = frequencies.get(num); if (!current) set(num, 1) else set(num, current + 1)` where `frequencies.set(num, (frequencies.get(num) ?? 0) + 1)` says it in one line.",
          "Annotations TypeScript already infers: `let sum: number = 0`, `moves: number[]`, `(p: string)`.",
          "`file.split('').map(...)` copies the letters into an array only to map them; `Array.from(file, p => colors[p])` skips the copy.",
          'The "this cannot happen" message is wrong: it fires on every red-less program; the jump term `((next[0] - index + totalColors) % totalColors) - totalColors` has no comment, and `indexAmount` doesn\'t say it holds the visit order.',
        ],
      },
      Arnau: {
        approach:
          "No simulation at all: counts the colours and returns a closed formula, (letters − 1) × 6 + 1 + a correction that depends on the lowest colour present after red.",
        scores: { correctness: 10, performance: 10, readability: 5, idiomatic: 6 },
        timeMs: 0.19,
        scaledMs: 1.3,
        pros: [
          "Right on real (6451), sample (91) and every corner case run: 'v' = 5, 'rrrr' = 24, 'bgy' = 14, 'gb' = 9, 'oooyyyb' = 37.",
          "Sees the answer only depends on the program length and the first colour present after red: 1.3 ms on a 50,000-letter program.",
        ],
        cons: [
          "`var edgecase` instead of let.",
          "`arrCount[i][1] == 0` instead of ===.",
          "`leterCount.get(a)! + 1` needs the ! only because of the bare get; `(leterCount.get(a) ?? 0) + 1` needs neither it nor the prefill.",
          'Needless copies: `(file).split("")` only for its length and a forEach that a for-of over the string does, and `repeatingString.split("").map(...)`.',
          "`(input.length - 1) * 6 + 1 + edgecase` has no comment on why it holds, and `edgecase` is the central term (colours skipped after red), not an edge case.",
        ],
      },
      Joel: {
        language: "java",
        approach:
          "Simulates the rule: for each move, tries the colours from farthest to nearest (charAtMaxDistanceAtRanking), finds one in the remaining program with indexOf, deletes it with a StringBuilder and copies that back into the String.",
        scores: { correctness: 10, performance: 4, readability: 7, idiomatic: 6 },
        timeMs: 0.42,
        scaledMs: 102,
        pros: [
          "Right on real (6451), sample (91) and every corner case run, red-less ones included: 'v' = 5, 'bgy' = 14, 'gb' = 9, 'oooyyyb' = 37, 'ovoybg' = 31.",
          "Follows the statement's greedy rule literally (own colour first, then each colour further behind), so any program shape is handled.",
        ],
        cons: [
          "`instructions = sb.toString()` rebuilds the whole String from the StringBuilder on every move, then indexOf scans it again: quadratic, 102 ms on a 50,000-letter program. Counting each colour once is enough.",
          "`public static List<Character> waypointPatternColors` and `public static int sizePattern` are public, non-final statics used as constants.",
          'List<Character> indexOf/get box a char on every move of the hot loop; "roygbv".indexOf/charAt work on primitives.',
          "`catch (Exception e)` on top of `catch (IOException e)`: nothing else in the block can throw a checked exception.",
          "charAtMaxDistanceAtRanking takes the index, turns it into a char and back into an index; its parameter is named nextBestPos though it holds the ranking, and `(currentPosIdx - nextBestPos + sizePattern + 1) % sizePattern` has no comment.",
        ],
      },
      Reference: {
        approach:
          "No simulation: a comment shows the greedy robot uses up each colour and walks the colours backwards from red, so the answer is n × 6 − (6 − lowest), lowest being the smallest colour after red in the program.",
        scores: { correctness: 10, performance: 9, readability: 10, idiomatic: 10 },
        timeMs: 0.23,
        scaledMs: 2.3,
        pros: [
          "Right on real (6451), sample (91) and every corner case run: 'v' = 5, 'rrrr' = 24, 'bgy' = 14, 'gb' = 9, 'oooyyyb' = 37, 'ovoybg' = 31.",
          "The block comment proves the shortcut: the robot uses up its colour, walks the present colours backwards from red and never returns, so only the lowest non-red colour sets the shortfall.",
          "The closed form `program.length * LAP - (LAP - lowest)` is one line once the comment is read; 2.3 ms on a 50,000-letter program.",
        ],
        cons: [],
      },
    },
  },
});
