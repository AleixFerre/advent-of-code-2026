/**
 * What each part asks and how every member's solution to it is rated, and the
 * rankings that follow from those ratings.
 * Pure: no framework, DOM or storage access.
 */
import { REFERENCE, TEAM, type Author } from "./author";
import { PARTS, type Part } from "./day";

/** What a score out of 10 is made of; the overall note is their mean. */
export const CRITERIA = ["correctness", "readability", "performance", "idiomatic"] as const;
export type Criterion = (typeof CRITERIA)[number];

/** The language a solution is judged in: idiomatic means idiomatic for it. */
export type ReviewLanguage = "ts" | "java";

const LANGUAGE_NAME: Record<ReviewLanguage, string> = { ts: "TS", java: "Java" };

/** Labels for scores that mix languages (averages): "Idiomatic code". */
export const CRITERION_LABEL: Record<Criterion, string> = {
  correctness: "Correctness",
  readability: "Readability",
  performance: "Performance",
  idiomatic: "Idiomatic code",
};

/** A criterion's label for one solution: "Idiomatic Java" for a Java one. */
export function criterionLabel(criterion: Criterion, language: ReviewLanguage = "ts"): string {
  return criterion === "idiomatic" ? `Idiomatic ${LANGUAGE_NAME[language]}` : CRITERION_LABEL[criterion];
}

export interface SolutionReview {
  /** What it was judged as; TypeScript unless said otherwise. */
  language?: ReviewLanguage;
  /** Short description of the approach. */
  approach: string;
  /** Each criterion out of 10. */
  scores: Record<Criterion, number>;
  /** Median run time on the real input, in milliseconds. */
  timeMs?: number;
  /** Median run time on the part's scaled-up input (`PartReview.scaledInput`), in milliseconds. */
  scaledMs?: number;
  pros: string[];
  cons: string[];
}

export interface PartReview {
  /** The problem in our own words, without the story. */
  problem: string;
  /** The bigger input every solution is also timed on, e.g. "a 400×400 grid". */
  scaledInput?: string;
  /**
   * Keyed by the author's first name, as in `TEAM`, or `REFERENCE` for the reference
   * solution: shown with the others, never ranked.
   */
  solutions: Partial<Record<string, SolutionReview>>;
}

/** A day's reviews, declared in `src/days/day-XX/review.ts`. */
export type DayReview = Partial<Record<Part, PartReview>>;

export function defineReview(review: DayReview): DayReview {
  return review;
}

/** The note out of 10: the mean of the criteria, to one decimal. */
export function overallScore(scores: Record<Criterion, number>): number {
  const mean = CRITERIA.reduce((sum, c) => sum + scores[c], 0) / CRITERIA.length;
  return Math.round(mean * 10) / 10;
}

export interface RankedSolution {
  /** 1 for the best; solutions that tie on every criterion share a place. */
  rank: number;
  author: Author;
  score: number;
  review: SolutionReview;
}

/** Ties on the overall note go to the more correct, then faster, then more readable solution. */
export const TIE_BREAKERS: readonly Criterion[] = ["correctness", "performance", "readability", "idiomatic"];

function compare(a: Omit<RankedSolution, "rank">, b: Omit<RankedSolution, "rank">): number {
  if (a.score !== b.score) return b.score - a.score;
  for (const c of TIE_BREAKERS) {
    if (a.review.scores[c] !== b.review.scores[c]) return b.review.scores[c] - a.review.scores[c];
  }
  return 0;
}

function authorNamed(name: string): Author {
  return [...TEAM, REFERENCE].find((author) => author.name === name) ?? { name };
}

/** A part's reviewed solutions, reference ones included, in no particular order. */
function scored(part: PartReview): Omit<RankedSolution, "rank">[] {
  return Object.entries(part.solutions)
    .filter((entry): entry is [string, SolutionReview] => entry[1] !== undefined)
    .map(([name, review]) => ({ author: authorNamed(name), score: overallScore(review.scores), review }));
}

/** The part's reference solution, if reviewed: shown beside the ranking, not in it. */
export function referenceOf(part: PartReview): Omit<RankedSolution, "rank"> | undefined {
  return scored(part).find((solution) => solution.author.reference);
}

/** A part's solutions, best first. Reference solutions aren't ranked. */
export function rankPart(part: PartReview): RankedSolution[] {
  const entries = scored(part)
    .filter((solution) => !solution.author.reference)
    .sort(compare);

  const ranked: RankedSolution[] = [];
  entries.forEach((entry, i) => {
    const previous = ranked[i - 1];
    const rank = previous && compare(previous, entry) === 0 ? previous.rank : i + 1;
    ranked.push({ ...entry, rank });
  });
  return ranked;
}

/** A reviewed part of some day, for the general ranking. */
export interface ReviewedPart {
  day: number;
  part: Part;
  ranking: RankedSolution[];
  /** The reference solution, if reviewed: measured against, never ranked. */
  reference?: Omit<RankedSolution, "rank">;
}

/** Every reviewed part of the given days, in day and part order. */
export function reviewedParts(days: readonly { number: number; review?: DayReview }[]): ReviewedPart[] {
  return days.flatMap(({ number, review }) =>
    PARTS.flatMap((part): ReviewedPart[] => {
      const partReview = review?.[part];
      if (!partReview) return [];
      const reference = referenceOf(partReview);
      return [{ day: number, part, ranking: rankPart(partReview), ...(reference ? { reference } : {}) }];
    }),
  );
}

export interface Standing {
  /** 1 for the best; equal averages share a place. */
  rank: number;
  author: Author;
  /** Mean of the notes of every reviewed part, to one decimal. */
  average: number;
  /** Mean of each criterion over those parts, to one decimal. */
  criteria: Record<Criterion, number>;
  /** Parts reviewed. */
  parts: number;
  /** Parts where they came first (ties included). */
  wins: number;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Everyone's standing over every reviewed part, best first. */
export function standings(parts: readonly ReviewedPart[]): Standing[] {
  const byAuthor = new Map<string, { author: Author; notes: number[]; scores: Record<Criterion, number>[]; wins: number }>();
  for (const { ranking } of parts) {
    for (const { author, score, review, rank } of ranking) {
      const entry = byAuthor.get(author.name) ?? { author, notes: [], scores: [], wins: 0 };
      entry.notes.push(score);
      entry.scores.push(review.scores);
      if (rank === 1) entry.wins++;
      byAuthor.set(author.name, entry);
    }
  }

  const mean = (values: number[]) => values.reduce((sum, v) => sum + v, 0) / values.length;
  const rows = [...byAuthor.values()]
    .map(({ author, notes, scores, wins }) => ({
      author,
      average: round1(mean(notes)),
      criteria: Object.fromEntries(CRITERIA.map((c) => [c, round1(mean(scores.map((s) => s[c])))])) as Record<
        Criterion,
        number
      >,
      parts: notes.length,
      wins,
    }))
    .sort((a, b) => b.average - a.average || b.wins - a.wins);

  // Sorted, so the first row equal to this one gives the place they share.
  return rows.map((row) => ({
    ...row,
    rank: rows.findIndex((other) => other.average === row.average && other.wins === row.wins) + 1,
  }));
}

/** "0.53 ms", "12 ms", "1.2 s". */
export function formatTime(ms: number): string {
  if (ms >= 1000) return `${round1(ms / 1000)} s`;
  if (ms >= 10) return `${Math.round(ms)} ms`;
  return `${Math.round(ms * 100) / 100} ms`;
}
