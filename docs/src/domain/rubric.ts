/**
 * How every solution is scored: what each criterion counts, what it never
 * counts, and the scale behind each note. The Rubric page shows it to the
 * team, and the reviews in `days/day-XX/review.ts` follow it.
 * Pure: no framework, DOM or storage access.
 */
import type { Criterion } from "./review";

/** A short label for the page, and the full rule behind it (shown on hover). */
export interface Rule {
  label: string;
  detail: string;
}

export type PrincipleIcon = "balance" | "blind" | "file" | "inbox" | "receipt" | "one" | "layers";

/** Rules that hold for every criterion and every member. */
export const PRINCIPLES: readonly (Rule & { icon: PrincipleIcon })[] = [
  {
    icon: "balance",
    label: "Same rules for everyone",
    detail: "A habit costs the same points whoever wrote it, in any language.",
  },
  {
    icon: "blind",
    label: "Blind review",
    detail: "The reviewer sees every file under a letter, the reference's too, never who wrote it.",
  },
  {
    icon: "file",
    label: "The code as written",
    detail: "Java is judged and timed as Java, never as its TypeScript port.",
  },
  {
    icon: "inbox",
    label: "Only real puzzle inputs",
    detail: "Inputs the puzzle never gives don't count.",
  },
  {
    icon: "receipt",
    label: "Every point has a reason",
    detail: "A case that was run, a measured time or a line of code.",
  },
  {
    icon: "one",
    label: "One issue, one criterion",
    detail: "A weakness is never charged twice.",
  },
  {
    icon: "layers",
    label: "Substance over looks",
    detail: "Doc comments and long names earn nothing by just being there.",
  },
];

export interface ScaleStep {
  /** The note, or a range of notes such as "7–8". */
  score: string;
  /** Where the step sits, out of 10, for drawing it. */
  level: number;
  label: string;
}

export interface CriterionRubric {
  criterion: Criterion;
  /** The question the criterion answers. */
  question: string;
  scale: readonly ScaleStep[];
  counts: readonly Rule[];
  doesNotCount: readonly Rule[];
}

export const CORRECTNESS: CriterionRubric = {
  criterion: "correctness",
  question: "Does it print the answer on every input the puzzle can give?",
  scale: [
    { score: "10", level: 10, label: "Right everywhere" },
    { score: "7–8", level: 7.5, label: "Misses an allowed case" },
    { score: "5–6", level: 5.5, label: "Stops before the answer" },
    { score: "≤ 4", level: 4, label: "Wrong on the real input" },
  ],
  counts: [
    { label: "Real input", detail: "The answer on the real input." },
    { label: "Examples", detail: "The answers on the puzzle's examples." },
    { label: "Generated inputs", detail: "Random inputs shaped like the real one, checked against the reference." },
    { label: "Allowed corner cases", detail: "What the statement allows: ties, values at their limits, the edges of a grid." },
    { label: "The whole answer", detail: "Computing it to the end, last step included." },
  ],
  doesNotCount: [
    { label: "Trailing newline", detail: "The inputs have none." },
    { label: "CRLF", detail: "Windows line endings: the inputs have none." },
    { label: "Stray characters", detail: "Characters outside the puzzle's alphabet, and what the code does with them." },
    { label: "Empty input", detail: "Or one too small for the question, like fewer than three IDs." },
    { label: "Against the rules", detail: "Inputs the statement rules out, like a two-digit operand where it says one digit." },
    { label: "Missing kinds", detail: "An input without one of the kinds the statement lists, like a keypad with no [bksp]: every listed kind appears at least once." },
    { label: "File path", detail: "Where the input is read from, hard-coded paths included." },
    { label: "Print format", detail: "How the answer is printed." },
  ],
};

export const READABILITY: CriterionRubric = {
  criterion: "readability",
  question: "Can a teammate follow it on the first read?",
  scale: [
    { score: "10", level: 10, label: "Reads like the statement" },
    { score: "8–9", level: 8.5, label: "One or two rough spots" },
    { score: "6–7", level: 6.5, label: "Takes some effort" },
    { score: "4–5", level: 4.5, label: "Hard going" },
  ],
  counts: [
    { label: "Names", detail: "Names that say what a value holds, not just its type or a single letter." },
    { label: "Steps", detail: "How the work is split into steps, and how long each one is." },
    { label: "Why-comments", detail: "A comment that explains why, on the step that needs it." },
    { label: "Wrong comments", detail: "A comment that says the wrong thing misleads more than none." },
  ],
  doesNotCount: [
    { label: "Comment language", detail: "Catalan, Spanish or English, or a mix." },
    { label: "Echo comments", detail: "Comments or doc comments that repeat what the code says." },
    { label: "Part 2 repeating part 1", detail: "Each part lives in its own file." },
    { label: "Formatting", detail: "As long as it's consistent." },
  ],
};

/**
 * Upper bounds of each performance step, in times slower than the part's fastest solution
 * (the base: always a 10 and a crown). Up to 1.5× is still a 10, and from there each doubling
 * of the time costs a point. Past the last bound it's a 1.
 */
export const PERFORMANCE_STEPS: readonly (readonly [maxRatio: number, score: number])[] = [
  [1.5, 10],
  [3, 9],
  [6, 8],
  [12, 7],
  [25, 6],
  [50, 5],
  [100, 4],
  [200, 3],
  [400, 2],
];

export const PERFORMANCE: CriterionRubric = {
  criterion: "performance",
  question: "How many times slower than the part's fastest solution is it?",
  scale: [
    ...PERFORMANCE_STEPS.map(([max, score]) => ({ score: String(score), level: score, label: `≤ ${max}×` })),
    { score: "1", level: 1, label: `> ${PERFORMANCE_STEPS.at(-1)![0]}×` },
  ],
  counts: [
    {
      label: "The fastest is the base",
      detail: "The solution with the best median on the 10× input, ties going to the real input, the reference included. It always gets a 10 and a crown.",
    },
    { label: "Real input", detail: "Every other solution's median time on the real input, divided by the fastest's." },
    { label: "10× input", detail: "The same ratio on an input 10× bigger or more: it shows a worse complexity." },
    { label: "The lower of the two", detail: "The note is the lower of both steps." },
  ],
  doesNotCount: [
    { label: "How it looks", detail: "An extra copy or a Map only matters through the time it costs." },
    { label: "Tiny differences", detail: "Differences inside one step of the scale." },
  ],
};

export const IDIOMATIC: CriterionRubric = {
  criterion: "idiomatic",
  question: "Does it use its language the way the language is meant to be used?",
  scale: [
    { score: "10", level: 10, label: "No habit from the list" },
    { score: "−1", level: 9, label: "Each different habit" },
  ],
  counts: [{ label: "Habits from the list", detail: "Each different habit costs one point; repeating it costs nothing more." }],
  doesNotCount: [
    { label: "Taste", detail: "Choices that are fine either way: for or forEach, an arrow or a function, a stream or a loop." },
    { label: "File paths", detail: "Hard-coded paths." },
    { label: "Speed", detail: "It belongs to performance." },
  ],
};

/** The habits that cost a point of idiomatic code, by language. */
export const HABITS: Readonly<Record<"TypeScript" | "Java", readonly Rule[]>> = {
  TypeScript: [
    { label: "var", detail: "var instead of const/let." },
    { label: "String", detail: "String (the wrapper object) instead of string." },
    { label: "x!", detail: "A needless ! or as." },
    { label: "has/get/set", detail: "has/get/set or if (!x) where ?? says it in one call." },
    { label: "==", detail: "== instead of ===." },
    { label: "let, never reassigned", detail: "let for a value that never changes." },
    { label: ": inferred types", detail: "Annotations TypeScript already infers on a variable, like const n: number = 0. A function's declared return type documents it and never counts." },
    { label: "every(side effect)", detail: "Side effects inside every, map or filter callbacks." },
    { label: "needless copies", detail: "toSorted on a fresh array, split then map, spreads to read one entry." },
  ],
  Java: [
    { label: "equals/hashCode", detail: "A hand-written class where a record would do." },
    { label: "Collectors.toList()", detail: "Instead of .toList() (Java 16+)." },
    { label: "boxing in hot loop", detail: "List<Character>, List<Integer>, Objects.hash in the hottest loop." },
    { label: "catch (Exception)", detail: "On top of the specific exception." },
    { label: "public static", detail: "Public, non-final static fields as constants." },
    { label: "String in a loop", detail: "Rebuilding a String from a StringBuilder on every turn." },
    { label: "return null", detail: "Instead of an empty value." },
    { label: "by hand", detail: "Allocating or reading by hand what the standard library does in one call." },
  ],
};

export const RUBRIC: readonly CriterionRubric[] = [CORRECTNESS, PERFORMANCE, READABILITY, IDIOMATIC];

/** When a member's solution earns a crown on a criterion (see `crownsOver` in review.ts). */
export const CROWN_RULES: readonly Rule[] = [
  {
    label: "Fastest solution",
    detail: "The part's fastest solution gets the performance crown, on top of its 10. If the reference is the fastest, no one gets it.",
  },
  { label: "Higher score", detail: "Correctness, readability or idiomatic code scored above the reference's on the same part, all graded blind." },
  { label: "No free 10★", detail: "The reference is graded like everyone: performance against the fastest solution, the rest by the blind reviewer." },
];

/** The performance note for a solution `ratio` times slower than the part's fastest. */
export function performanceScore(ratio: number): number {
  return PERFORMANCE_STEPS.find(([max]) => ratio <= max)?.[1] ?? 1;
}

/** The performance note from the real input and the scaled-up one: the lower of the two. */
export function performanceNote(realRatio: number, scaledRatio?: number): number {
  return Math.min(performanceScore(realRatio), scaledRatio === undefined ? 10 : performanceScore(scaledRatio));
}
