import type { Author } from "../domain/author";
import { PARTS, type Day, type Part } from "../domain/day";
import { rankPart } from "../domain/review";
import type { SolutionRepository } from "./ports";

/** The best-rated solution of a reviewed part. */
export interface PartWinner {
  part: Part;
  /** Everyone who shares first place; the first one's solution is the one played. */
  authors: Author[];
  /** Their note out of 10. */
  score: number;
  /** The winning solution's file variant (undefined for the main file), see `VizContext.variant`. */
  variant?: string;
}

/** Each reviewed part's winner, with the solution file they wrote. */
export async function winnersFor(solutions: SolutionRepository, day: Day): Promise<PartWinner[]> {
  const winners = await Promise.all(
    PARTS.map(async (part): Promise<PartWinner | undefined> => {
      const review = day.review?.[part];
      const first = review ? rankPart(review).filter((solution) => solution.rank === 1) : [];
      if (first.length === 0) return undefined;
      const authors = first.map((solution) => solution.author);
      const files = await solutions.loadAll(day.number, part);
      const file = files.find((f) => f.author.name === authors[0]!.name);
      return { part, authors, score: first[0]!.score, ...(file?.variant ? { variant: file.variant } : {}) };
    }),
  );
  return winners.filter((winner): winner is PartWinner => winner !== undefined);
}
