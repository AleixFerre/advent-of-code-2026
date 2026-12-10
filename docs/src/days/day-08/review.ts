import { defineReview } from "../../domain/review";

// Graded blind: the reviewer saw every file under a letter, the reference's too.
export default defineReview({
  1: {
    problem:
      "The input gives a seed, a password start and a password length. Step N appends, reversed, the N letters starting at the Nth letter of the string; once the string is long enough, the password is the letters from the start position on.",
    scaledInput: "an 8-letter seed, a start of 126,700 and 1,600 letters (100× the real start and length)",
    solutions: {
      Aleix: {
        approach:
          "Splits the input into lines and keeps what follows ': ' on each. Grows the string final step by step: final.slice(i - 1, 2i - 1) split into letters, toReversed, joined and appended, until final holds start + length letters; then prints final.slice(start - 1, start + length - 1).",
        scores: { correctness: 10, performance: 7, readability: 9, idiomatic: 9 },
        timeMs: 0.22,
        scaledMs: 3.65,
        pros: [
          "Right on the real input, the example, the 1,600-letter scaled input and 34 generated cases checked against a brute force",
          "Short and follows the statement directly: slice(i - 1, i + i - 1) is the 'N letters from the Nth letter'",
        ],
        cons: [
          "Builds the whole string and reverses each block through an array (split, toReversed, join): 3.65 ms on the scaled input, where tracing each password letter back to the seed skips the build",
          "Needless copies: split('').toReversed() copies an array split just created (reverse() works in place), and .split('\\n').map(l => l.split(': ')[1]) splits then maps where reading each line by index (or one regex) does without the extra array",
          "final is a vague name for the growing string",
        ],
      },
      Arnau: {
        approach:
          "Splits the input into lines and takes the seed (sequence), start and length by splitting on spaces. findOriginalLeter recursively maps a 1-based position past the seed back to an earlier one: inverseTriangularNumber gives the step as a float, its integer part is the step, and the fractional part times (value + 1) gives the offset inside the block; the source is 2*truncAprox - reminder. The loop concatenates sequence[findOriginalLeter(i)] for each position of the password.",
        scores: { correctness: 10, performance: 10, readability: 6, idiomatic: 10 },
        timeMs: 0.17,
        scaledMs: 0.39,
        pros: [
          "Right on the real input, the example, the 1,600-letter scaled input and 34 generated cases checked against a brute force",
          "Never builds the string: each letter is traced back to the seed, 0.39 ms on the scaled input",
          "Short: the whole trace fits in one six-line recursive function",
        ],
        cons: [
          "The hard step, Math.trunc((aproxLeterPos-truncAprox)*(aproxLeterPos+1))-1, has no comment: why the fractional part times (x + 1) gives the offset inside the block has to be worked out by hand",
          "Names that mislead: aproxLeterPos holds a step number, not a letter position, and reminder holds an offset (remainder)",
        ],
      },
      Joel: {
        language: "java",
        approach:
          "main reads the lines, splits each on ':' and fills seed, passwordStart and passwordLength in a switch, inside a try with IOException, NumberFormatException and Exception handlers. findPasswordFromSeed grows a StringBuilder step by step: substring(step - 1, 2*step - 1), reversed with a new StringBuilder, appended, until it reaches passwordStart + passwordLength - 1 letters; then it returns the substring at passwordStart - 1.",
        scores: { correctness: 10, performance: 10, readability: 8, idiomatic: 9 },
        timeMs: 0.227,
        scaledMs: 0.463,
        pros: [
          "Right on the real input, the example, the 1,600-letter scaled input and 34 generated cases checked against a brute force",
          "Stops growing the string exactly at the last letter the password needs (passwordStart + passwordLength - 1)",
          "Follows the statement step for step: take N letters from the Nth, reverse, append",
        ],
        cons: [
          "Dead branch: the else 'fallback safety' can never run, as the comment just above it says itself (sb.length() is always >= endIndex); it only makes the loop longer to read",
          "catch (Exception e) on top of IOException and NumberFormatException",
        ],
      },
      Reference: {
        approach:
          "parse reads seed, start and length with one regex; readPassword asks letterAt for each 0-based position, which keeps replacing the position with sourceOf(position - seed.length) until it falls inside the seed. sourceOf finds the step with stepThatWrote (a square root of the triangle-number inverse, corrected by two while loops against triangle()) and mirrors the offset inside that step's block to 2*step - 2 - offset. The string is never built.",
        scores: { correctness: 10, performance: 10, readability: 10, idiomatic: 10 },
        timeMs: 0.18,
        scaledMs: 0.4,
        pros: [
          "Right on the real input, the example, the 1,600-letter scaled input and 34 generated cases checked against a brute force (starts inside the seed, at the seed's last letter and just past it, 2- to 26-letter seeds, passwords up to 2,000 letters)",
          "Never builds the string: each letter is traced back to the seed in a few jumps, 0.4 ms on the scaled input",
          "The header comment and the comment on stepThatWrote explain why the arithmetic works and why the square root needs the two correcting loops",
          "Small functions named after what they return: letterAt, sourceOf, stepThatWrote, triangle",
        ],
        cons: [],
      },
    },
  },
  2: {
    problem: "Same input, but 100,000,000,000,000 is added to the password start: far too far along to build the string.",
    scaledInput: "an 8-letter seed, a start of 1,267,000,000,000 (plus the 10¹⁴) and 1,600 letters (100× the real letters)",
    solutions: {
      Aleix: {
        approach:
          "Adds 100000000000000 to the start. letraEn traces each 1-based position p back to the seed: it scans k = 1, 2, … until fin(k, n), the end of block k, reaches p, takes the index j inside the block and jumps to q = 2k - j, until p falls in the seed.",
        scores: { correctness: 10, performance: 1, readability: 8, idiomatic: 9 },
        timeMs: 341,
        scaledMs: 34789,
        pros: [
          "Right on the real input (dppcsdpghwbsdpgc), the example (edebcaac), the scaled input and 4 generated cases checked against an exact BigInt trace",
          "Traces each letter back instead of building the string, with fin(k) and the comments on the block bounds explaining the jump",
        ],
        cons: [
          "Finds the block by counting k up from 1 (while (fin(k, n) < p) k++), about 1.4e7 steps for each letter near 1e14: 341 ms on the real input and 34,789 ms on the 1,600-letter scaled input; inverting k(k+1)/2 with a square root finds it at once",
          "Single-letter names p, n, k, j, q carry the whole trace; only the comments say what they hold",
          "Needless copies: .split('\\n').map(l => l.split(': ')[1]) splits then maps where reading each line by index (or one regex) does without the extra array",
        ],
      },
      Arnau: {
        approach:
          "Same as part 1, with 100000000000000 added to the start: findOriginalLeter traces each position back to the seed through the float inverse triangular number, and the letters are concatenated.",
        scores: { correctness: 10, performance: 10, readability: 6, idiomatic: 10 },
        timeMs: 0.21,
        scaledMs: 0.49,
        pros: [
          "Right on the real input (dppcsdpghwbsdpgc), the example (edebcaac), the scaled input and 24 generated cases checked against an exact BigInt trace, passwords up to 3,000 letters included",
          "Never builds the string: 0.49 ms on the scaled input with 1,600 letters near 1e14",
          "The float trace holds near 1e14 with no correction step: same short recursive function as part 1",
        ],
        cons: [
          "Same as part 1: the fractional-part-times-(x + 1) step that finds the offset has no comment",
          "Same as part 1: aproxLeterPos holds a step, reminder an offset",
        ],
      },
      Reference: {
        approach:
          "Same trace as part 1, with START_SHIFT = 100_000_000_000_000 added to the start: letterAt follows sourceOf back to the seed, stepThatWrote takes a square root and corrects it with two while loops against triangle(), so the exact step is found even near 1e14.",
        scores: { correctness: 10, performance: 10, readability: 10, idiomatic: 10 },
        timeMs: 0.17,
        scaledMs: 0.6,
        pros: [
          "Right on the real input (dppcsdpghwbsdpgc), the example (edebcaac), the scaled input and 24 generated cases checked against an exact BigInt trace, passwords up to 3,000 letters included",
          "Guards the float square root near 1e14 with the two while loops, and the header says why every value stays exact (below 1e15, inside 2^53)",
          "0.6 ms on the scaled input with 1,600 letters at 1.267e12 + 1e14",
          "START_SHIFT written with separators, so the 14 zeros can be checked at a glance",
        ],
        cons: [],
      },
    },
  },
});
