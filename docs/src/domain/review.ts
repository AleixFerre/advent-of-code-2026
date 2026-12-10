/**
 * What each part asks and how every member's solution to it is rated, and the
 * rankings that follow from those ratings.
 * Pure: no framework, DOM or storage access.
 */
import { REFERENCE, TEAM, type Author } from "./author";
import { PARTS, type Part } from "./day";
import { performanceNote } from "./rubric";

/** What a score out of 10 is made of, heaviest first; the overall note is their weighted mean. */
export const CRITERIA = ["correctness", "performance", "readability", "idiomatic"] as const;
export type Criterion = (typeof CRITERIA)[number];

/** How much each criterion weighs in the overall note: 4·correctness + 3·performance + 2·readability + 1·idiomatic. */
export const WEIGHTS: Record<Criterion, number> = { correctness: 4, performance: 3, readability: 2, idiomatic: 1 };
const TOTAL_WEIGHT = CRITERIA.reduce((sum, c) => sum + WEIGHTS[c], 0);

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

/** The note out of 10: the criteria's mean weighted by `WEIGHTS`, to one decimal. */
export function overallScore(scores: Record<Criterion, number>): number {
  const mean = CRITERIA.reduce((sum, c) => sum + WEIGHTS[c] * scores[c], 0) / TOTAL_WEIGHT;
  return Math.round(mean * 10) / 10;
}

type Times = Pick<SolutionReview, "timeMs" | "scaledMs">;

/**
 * The times of the part's fastest solution, the base every performance note is
 * measured against, the reference's included. The fastest is the best median on
 * the scaled-up input, ties going to the real input (the real input alone when
 * nothing was timed at scale).
 */
export function fastestTimes(part: PartReview): Times {
  const timed = Object.values(part.solutions).filter((s): s is SolutionReview => s?.timeMs !== undefined);
  const atScale = timed.filter((s) => s.scaledMs !== undefined);
  const pool = atScale.length ? atScale : timed;
  const best = pool.reduce<SolutionReview | undefined>(
    (best, s) =>
      !best || (s.scaledMs ?? 0) < (best.scaledMs ?? 0) || (s.scaledMs === best.scaledMs && s.timeMs! < best.timeMs!) ? s : best,
    undefined,
  );
  if (!best) return {};
  return { timeMs: best.timeMs, ...(atScale.length ? { scaledMs: best.scaledMs } : {}) };
}

/** Whether a solution is the part's fastest (`fastestTimes`): it gets a 10 and the performance crown. */
export function isFastest(part: PartReview, solution: Times): boolean {
  const fastest = fastestTimes(part);
  return solution.timeMs !== undefined && solution.timeMs === fastest.timeMs && solution.scaledMs === fastest.scaledMs;
}

/** The performance note a solution's times earn in its part: how many times slower than the fastest (`performanceNote`). */
export function performanceIn(part: PartReview, solution: Times): number | undefined {
  const fastest = fastestTimes(part);
  if (solution.timeMs === undefined || fastest.timeMs === undefined) return undefined;
  const scaledRatio =
    solution.scaledMs !== undefined && fastest.scaledMs !== undefined ? solution.scaledMs / fastest.scaledMs : undefined;
  return performanceNote(solution.timeMs / fastest.timeMs, scaledRatio);
}

/**
 * A member's crowns in a part: performance when theirs is the part's fastest
 * solution (none when the reference is), and each other criterion scored
 * above the reference's, which is graded blind like everyone.
 */
export function crownsOver(
  solution: Pick<RankedSolution, "review" | "fastest">,
  reference: SolutionReview | undefined,
): Criterion[] {
  return CRITERIA.filter((c) =>
    c === "performance" ? solution.fastest : reference !== undefined && solution.review.scores[c] > reference.scores[c],
  );
}

/** Each ranked member's crowns (`crownsOver`), by criterion, over the given parts, in team order. */
export function crownTally(parts: readonly ReviewedPart[]): { author: Author; crowns: Record<Criterion, number>; total: number }[] {
  const byAuthor = new Map<string, { author: Author; crowns: Record<Criterion, number>; total: number }>();
  for (const { ranking, reference } of parts) {
    for (const { author, review, fastest } of ranking) {
      const entry = byAuthor.get(author.name) ?? {
        author,
        crowns: Object.fromEntries(CRITERIA.map((c) => [c, 0])) as Record<Criterion, number>,
        total: 0,
      };
      for (const c of crownsOver({ review, fastest }, reference?.review)) {
        entry.crowns[c]++;
        entry.total++;
      }
      byAuthor.set(author.name, entry);
    }
  }
  const order = (name: string) => TEAM.findIndex((member) => member.name === name);
  return [...byAuthor.values()].sort((a, b) => order(a.author.name) - order(b.author.name));
}

export interface RankedSolution {
  /** 1 for the best; solutions that tie on every criterion share a place. */
  rank: number;
  author: Author;
  score: number;
  review: SolutionReview;
  /** The part's fastest solution (`isFastest`): a performance crown for a member. */
  fastest: boolean;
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
    .map(([name, review]) => ({
      author: authorNamed(name),
      score: overallScore(review.scores),
      review,
      fastest: isFastest(part, review),
    }));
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
  /** Mean of the notes of every reviewed part, to one decimal: a part they sent no code for counts as a 0. */
  average: number;
  /** Mean of each criterion over those parts, to one decimal, with the same 0s. */
  criteria: Record<Criterion, number>;
  /** Parts counted in the mean: every reviewed part. */
  parts: number;
  /** Of those, the parts they sent no code for (`NO_SUBMISSION`). */
  missed: number;
  /** Parts where they came first (ties included). */
  wins: number;
}

/** What a member who sent no code for a reviewed part scores on it: 0 on every criterion, so a 0 note. */
export const NO_SUBMISSION: Readonly<Record<Criterion, number>> = Object.freeze(
  Object.fromEntries(CRITERIA.map((c) => [c, 0])) as Record<Criterion, number>,
);

const round1 = (n: number) => Math.round(n * 10) / 10;

/**
 * Everyone's standing over every reviewed part, best first. Every member of
 * the team is counted on every reviewed part: a part they sent no code for
 * scores `NO_SUBMISSION`, a 0 that pulls their mean down.
 */
export function standings(parts: readonly ReviewedPart[]): Standing[] {
  type Tally = { author: Author; notes: number[]; scores: Record<Criterion, number>[]; missed: number; wins: number };
  const byAuthor = new Map<string, Tally>();
  const tally = (author: Author) => byAuthor.get(author.name) ?? { author, notes: [], scores: [], missed: 0, wins: 0 };
  for (const { ranking } of parts) {
    for (const { author, score, review, rank } of ranking) {
      const entry = tally(author);
      entry.notes.push(score);
      entry.scores.push(review.scores);
      if (rank === 1) entry.wins++;
      byAuthor.set(author.name, entry);
    }
    for (const member of TEAM) {
      if (ranking.some((solution) => solution.author.name === member.name)) continue;
      const entry = tally(member);
      entry.notes.push(overallScore(NO_SUBMISSION));
      entry.scores.push(NO_SUBMISSION);
      entry.missed++;
      byAuthor.set(member.name, entry);
    }
  }

  const mean = (values: number[]) => values.reduce((sum, v) => sum + v, 0) / values.length;
  const rows = [...byAuthor.values()]
    .map(({ author, notes, scores, missed, wins }) => ({
      author,
      average: round1(mean(notes)),
      criteria: Object.fromEntries(CRITERIA.map((c) => [c, round1(mean(scores.map((s) => s[c])))])) as Record<
        Criterion,
        number
      >,
      parts: notes.length,
      missed,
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
