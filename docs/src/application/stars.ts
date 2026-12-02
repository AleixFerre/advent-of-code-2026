import { PARTS } from "../domain/day";
import type { SolutionRepository } from "./ports";

/** Stars a day has earned: one per part whose solution file exists. */
export async function starsFor(solutions: SolutionRepository, day: number): Promise<number> {
  const files = await Promise.all(PARTS.map((part) => solutions.load(day, part)));
  return files.filter(Boolean).length;
}
