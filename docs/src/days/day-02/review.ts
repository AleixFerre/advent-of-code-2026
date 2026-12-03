import { defineReview } from "../../domain/review";

export default defineReview({
  1: {
    problem:
      "Waypoints repeat forever in the colour order r o y g b v, and the robot starts on a red one. Each letter of the program sends it to the next waypoint of that colour: 1 to 5 steps for another colour, a full 6 for the same colour. Add up the distance of the whole program.",
    solutions: {
      Aleix: {
        approach:
          "Maps each letter to its index 0–5 and walks the program once; each step is ((next − current + 5) mod 6) + 1, which turns the same colour into 6 instead of 0.",
        scores: { correctness: 9, readability: 9, performance: 9, idiomatic: 8 },
        timeMs: 0.22,
        pros: [
          "One pass, constant work per letter: as fast as the reference on the real input",
          "The comment explains the shift-by-one trick behind the formula",
          "Trims the input, so a trailing newline is fine",
        ],
        cons: [
          "An unexpected character maps to undefined and turns the sum into NaN without a word",
          "Record<string, number> plus annotations on every let are noise TypeScript already infers",
          "split('') then map builds two arrays of the program where one would do",
        ],
      },
      Arnau: {
        approach:
          "Precomputes a \"cheatmap\" with the distance for all 36 colour pairs, prepends an r for the start, then adds up the distance of every pair of neighbouring letters.",
        scores: { correctness: 6, readability: 5, performance: 8, idiomatic: 4 },
        timeMs: 0.28,
        pros: ["The lookup table is a neat idea: no arithmetic in the loop", "Prepending r removes the start special case"],
        cons: [
          "Doesn't trim: a trailing newline looks up \"v\\n\" and the answer is NaN",
          "The table formula ((6 − (a − b) − 1) % 6) + 1 is hard to check by eye",
          "String (the wrapper object) instead of string, var, and a ! on every lookup",
          "Copies the whole program twice ('r' + file, then split) and builds a new string key on each step, where an index into the table would do",
        ],
      },
      Joel: {
        language: "java",
        approach:
          "Reads the file with Files.readString and trims it, then walks it char by char: indexOf in a List<Character> gives each colour's position and (next − current + 6) % 6 the distance, with 0 turned into a full turn of 6.",
        scores: { correctness: 10, readability: 8, performance: 10, idiomatic: 7 },
        timeMs: 0.41,
        pros: [
          "Skips any character that isn't a colour: odd input can't break it",
          "A long for the total: no overflow on a huge program",
          "The full-turn case is an explicit if, easy to follow",
        ],
        cons: [
          "Everything lives in main, reading a hard-coded absolute path on his own machine",
          "List<Character> + indexOf boxes every char; \"roygbv\".indexOf(c) does the same without boxing",
          "catch (Exception e) after IOException turns any bug into a printed message",
        ],
      },
      Reference: {
        approach:
          "parseProgram turns the program into colour indices (skipping whitespace, rejecting anything else) and stepsBetween gives ((to − from + 5) mod 6) + 1; one loop adds the steps up.",
        scores: { correctness: 10, readability: 10, performance: 10, idiomatic: 10 },
        timeMs: 0.22,
        pros: [
          "stepsBetween's doc comment says why it's 1 to 6, not 0 to 5",
          "A wrong character is an error naming it, never a silent NaN",
          "One pass, and parseProgram builds the program in a single array",
        ],
        cons: [],
      },
    },
  },
  2: {
    problem:
      "The program may be reordered. Before each move the robot takes, from the letters left, the one that sends it furthest: its own colour (6 steps) first, then the colour just behind it (5), and so on. Find the total distance of that reordered program.",
    solutions: {
      Aleix: {
        approach:
          "Counts each colour, then visits colours instead of letters: starting at red, use up the current colour (6 steps each) and jump to the farthest colour left; adds the counts × 6 and corrects each jump between colours.",
        scores: { correctness: 6, readability: 7, performance: 9, idiomatic: 7 },
        timeMs: 0.26,
        pros: [
          "Real insight: once on a colour, every move is a full turn, so only the jumps between colours matter",
          "Linear time: 9 ms on a 50,000-letter program",
        ],
        cons: [
          "Assumes the program has a red: without one it logs \"this cannot happen\" and answers 0 (failed every random program without r)",
          "The sum correction ((next − index + 6) % 6) − 6 isn't explained",
          "Comments switch between Catalan and English",
          "Same split-then-map double array as part 1, and the four-line if (!current) … else … count from day 1",
        ],
      },
      Arnau: {
        approach:
          "No simulation at all: counts the colours and returns a closed formula, (letters − 1) × 6 + 1 + a correction that depends on the lowest colour present after red.",
        scores: { correctness: 7, readability: 4, performance: 10, idiomatic: 5 },
        timeMs: 0.22,
        pros: [
          "The cleverest one: the whole greedy walk boils down to one formula, the same one the reference uses",
          "Right on every random program tested, including ones without red",
          "Fastest everywhere: 1.8 ms on a 50,000-letter program",
        ],
        cons: [
          "Doesn't trim: a trailing newline counts as a letter and adds 6 (32 becomes 38 on the example)",
          "A formula this surprising needs a comment saying why it works; there is none",
          "var, a leterCount typo, edgecase as a name",
        ],
      },
      Joel: {
        language: "java",
        approach:
          "Simulates the rule: for each move, tries the colours from farthest to nearest (charAtMaxDistanceAtRanking), finds one in the remaining program with indexOf, deletes it with a StringBuilder and copies that back into the String.",
        scores: { correctness: 9, readability: 7, performance: 6, idiomatic: 6 },
        timeMs: 0.67,
        pros: [
          "Follows the statement step by step, so it is easy to trust",
          "Right on every test: missing colours, trailing newline, random programs",
        ],
        cons: [
          "Quadratic: every move searches the string and copies it back from the StringBuilder; 115 ms on 50,000 letters against 2–9 ms for the others",
          "A character that isn't a colour is never removed, so the while loop never ends",
          "Keeps the same text in a String and a StringBuilder and syncs them by hand",
          "Public, non-final static fields as constants; charAtMaxDistanceAtRanking is a cryptic name for a cryptic formula",
        ],
      },
      Reference: {
        approach:
          "No simulation: a comment shows the greedy robot uses up each colour and walks the colours backwards from red, so the answer is n × 6 − (6 − lowest), lowest being the smallest colour after red in the program.",
        scores: { correctness: 10, readability: 10, performance: 10, idiomatic: 10 },
        timeMs: 0.22,
        pros: [
          "Arnau's closed formula, with the reasoning written next to it",
          "Right with a trailing newline, without red, with only red and on an empty program",
          "Finds lowest in one pass over the program, with nothing else to build",
        ],
        cons: [],
      },
    },
  },
});
