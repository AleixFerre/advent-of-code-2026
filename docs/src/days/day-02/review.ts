import { defineReview } from "../../domain/review";

export default defineReview({
  1: {
    problem:
      "Waypoints repeat forever in the colour order r o y g b v, and the robot starts on a red one. Each letter of the program sends it to the next waypoint of that colour: 1 to 5 steps for another colour, a full 6 for the same colour. Add up the distance of the whole program.",
    scaledInput: "a 50,000-letter program",
    solutions: {
      Aleix: {
        approach:
          "Maps each letter to its index 0–5 and walks the program once; each step is ((next − current + 5) mod 6) + 1, which turns the same colour into 6 instead of 0.",
        scores: { correctness: 10, readability: 9, performance: 10, idiomatic: 8 },
        timeMs: 0.21,
        scaledMs: 2,
        pros: [
          "Right on the real input, the example and generated programs",
          "The comment explains the shift-by-one trick behind the formula",
          "One pass, constant work per letter: as fast as the reference, here and on 50,000 letters",
        ],
        cons: [
          "Record<string, number> plus annotations on every let are noise TypeScript already infers",
          "split('') then map builds two arrays of the program where one would do",
        ],
      },
      Arnau: {
        approach:
          "Precomputes a \"cheatmap\" with the distance for all 36 colour pairs, prepends an r for the start, then adds up the distance of every pair of neighbouring letters.",
        scores: { correctness: 10, readability: 6, performance: 9, idiomatic: 6 },
        timeMs: 0.27,
        scaledMs: 4.2,
        pros: [
          "Right on the real input, the example and generated programs",
          "The lookup table is a neat idea: no arithmetic in the loop",
          "Prepending r removes the start special case",
        ],
        cons: [
          "The table formula ((6 − (a − b) − 1) % 6) + 1 is hard to check by eye, and a, b and leterValue don't help",
          "Builds a new string key on every step: 4.2 ms on 50,000 letters, 1.8× the reference's 2.4 ms",
          "String (the wrapper object) instead of string, var, and a ! on every lookup",
          "Copies the whole program twice ('r' + file, then split) where an index would do",
        ],
      },
      Joel: {
        language: "java",
        approach:
          "Reads the file with Files.readString and trims it, then walks it char by char: indexOf in a List<Character> gives each colour's position and (next − current + 6) % 6 the distance, with 0 turned into a full turn of 6.",
        scores: { correctness: 10, readability: 9, performance: 10, idiomatic: 8 },
        timeMs: 0.21,
        scaledMs: 0.9,
        pros: [
          "Right on the real input, the example and generated programs",
          "The full-turn case is an explicit if, easy to follow",
          "As fast as the reference: 0.21 ms on the real input, 0.9 ms on 50,000 letters",
        ],
        cons: [
          "List<Character> + indexOf boxes every char; \"roygbv\".indexOf(c) does the same without boxing",
          "catch (Exception e) on top of IOException turns any bug into a printed message",
        ],
      },
      Reference: {
        approach:
          "parseProgram turns the program into colour indices (skipping whitespace, rejecting anything else) and stepsBetween gives ((to − from + 5) mod 6) + 1; one loop adds the steps up.",
        scores: { correctness: 10, readability: 10, performance: 10, idiomatic: 10 },
        timeMs: 0.22,
        scaledMs: 2.4,
        pros: [
          "stepsBetween's doc comment says why it's 1 to 6, not 0 to 5",
          "One pass, and parseProgram builds the program in a single array",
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
        scores: { correctness: 7, readability: 7, performance: 9, idiomatic: 7 },
        timeMs: 0.25,
        scaledMs: 3.5,
        pros: [
          "Real insight: once on a colour, every move is a full turn, so only the jumps between colours matter",
          "Linear time: 3.5 ms on 50,000 letters",
        ],
        cons: [
          "Assumes the program has a red: without one it logs \"this cannot happen\" and answers 0 (oygbvvbo gives 0, not 43)",
          "The sum correction ((next − index + 6) % 6) − 6 isn't explained",
          "1.6× the reference's time on 50,000 letters (3.5 ms against 2.3 ms)",
          "Same split-then-map double array, inferred annotations and four-line if (!current) … else … count as before",
        ],
      },
      Arnau: {
        approach:
          "No simulation at all: counts the colours and returns a closed formula, (letters − 1) × 6 + 1 + a correction that depends on the lowest colour present after red.",
        scores: { correctness: 10, readability: 6, performance: 10, idiomatic: 7 },
        timeMs: 0.19,
        scaledMs: 1.3,
        pros: [
          "The cleverest one: the whole greedy walk boils down to one formula, the same one the reference uses",
          "Right on every program tested, including ones without red (oygbvvbo gives 43)",
          "Fastest everywhere: 0.19 ms on the real input, 1.3 ms on 50,000 letters",
        ],
        cons: [
          "A formula this surprising needs a comment saying why it works; there is none",
          "edgecase and arrCount say little about what they hold",
          "var, == and a ! on every count",
        ],
      },
      Joel: {
        language: "java",
        approach:
          "Simulates the rule: for each move, tries the colours from farthest to nearest (charAtMaxDistanceAtRanking), finds one in the remaining program with indexOf, deletes it with a StringBuilder and copies that back into the String.",
        scores: { correctness: 10, readability: 7, performance: 5, idiomatic: 6 },
        timeMs: 0.42,
        scaledMs: 102,
        pros: [
          "Follows the statement step by step, so it is easy to trust",
          "Right on every program tested, including ones without red",
        ],
        cons: [
          "Quadratic: every move searches the string and copies it back from the StringBuilder; 102 ms on 50,000 letters, 45× the reference's 2.3 ms",
          "charAtMaxDistanceAtRanking is a cryptic name for an unexplained formula",
          "Keeps the same text in a String and a StringBuilder and syncs them by hand",
          "List<Character> boxing, public non-final static fields as constants, catch (Exception e) and a String rebuilt from the StringBuilder on every move",
        ],
      },
      Reference: {
        approach:
          "No simulation: a comment shows the greedy robot uses up each colour and walks the colours backwards from red, so the answer is n × 6 − (6 − lowest), lowest being the smallest colour after red in the program.",
        scores: { correctness: 10, readability: 10, performance: 10, idiomatic: 10 },
        timeMs: 0.23,
        scaledMs: 2.3,
        pros: [
          "Arnau's closed formula, with the reasoning written next to it",
          "Right without red and with only red",
          "Finds lowest in one pass over the program, with nothing else to build",
        ],
        cons: [],
      },
    },
  },
});
