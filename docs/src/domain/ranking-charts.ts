/**
 * The numbers behind the ranking page's charts: places part after part, run
 * times on a log scale and the reference's mean scores.
 * Pure: no framework, DOM or storage access.
 */
import type { Author } from "./author";
import { CRITERIA, crownsOver, type Criterion, type ReviewedPart } from "./review";

/** One member at one part of the place race. */
export interface RaceStop {
  rank: number;
  score: number;
  /**
   * Where to draw the dot among the members sharing this place, centred on 0:
   * -0.5 and 0.5 for two, -1, 0 and 1 for three. 0 when the place is theirs alone.
   */
  spread: number;
}

/** A member's place in every reviewed part, in the parts' order: undefined where they weren't reviewed. */
export interface RaceSeries {
  author: Author;
  stops: (RaceStop | undefined)[];
}

/** Each author's place, part after part. Tied members are spread in the order `authors` lists them. */
export function placeRace(parts: readonly ReviewedPart[], authors: readonly Author[]): RaceSeries[] {
  const series: RaceSeries[] = authors.map((author) => ({ author, stops: [] }));
  parts.forEach(({ ranking }, i) => {
    const entries = authors.map((author) => ranking.find((entry) => entry.author.name === author.name));
    entries.forEach((entry, a) => {
      if (!entry) return;
      const tied = entries.filter((other) => other?.rank === entry.rank);
      const spread = tied.indexOf(entry) - (tied.length - 1) / 2;
      series[a]!.stops[i] = { rank: entry.rank, score: entry.score, spread };
    });
    for (const s of series) s.stops.length = i + 1;
  });
  return series;
}

/** The powers of ten that cover `[min, max]`, for a log axis: 0.22 to 481 gives 0.1, 1, 10, 100, 1000. */
export function decades(min: number, max: number): number[] {
  const lo = Math.floor(Math.log10(min));
  const hi = Math.max(Math.ceil(Math.log10(max)), lo + 1);
  return Array.from({ length: hi - lo + 1 }, (_, i) => Number((10 ** (lo + i)).toPrecision(1)));
}

/** "1st", "2nd", "3rd", "4th". */
export function ordinal(rank: number): string {
  return `${rank}${rank === 1 ? "st" : rank === 2 ? "nd" : rank === 3 ? "rd" : "th"}`;
}

/** How many times slower than `reference` a run time is: "1.0×", "2.3×", "82×". */
export function timesSlower(ms: number, reference: number): string {
  const ratio = ms / reference;
  return `${ratio < 10 ? ratio.toFixed(1) : Math.round(ratio)}×`;
}

/** The mean of each criterion over the parts' reference solutions, to one decimal; undefined without any. */
export function referenceCriteria(parts: readonly ReviewedPart[]): Record<Criterion, number> | undefined {
  const scores = parts.flatMap(({ reference }) => (reference ? [reference.review.scores] : []));
  if (scores.length === 0) return undefined;
  const mean = (c: Criterion) => Math.round((scores.reduce((sum, s) => sum + s[c], 0) / scores.length) * 10) / 10;
  return Object.fromEntries(CRITERIA.map((c) => [c, mean(c)])) as Record<Criterion, number>;
}

/** A member's crowns at one part: the ones won there, and the total so far. */
export interface CrownStop {
  won: Criterion[];
  total: number;
  /** Where to draw the dot among members with the same total, as in `RaceStop.spread`. */
  spread: number;
}

/** A member's crowns piling up, part after part: a stop for every part, reviewed or not. */
export interface CrownSeries {
  author: Author;
  stops: CrownStop[];
}

/** Each author's crowns over the reference, accumulated part after part. Equal totals are spread in `authors` order. */
export function crownRace(parts: readonly ReviewedPart[], authors: readonly Author[]): CrownSeries[] {
  const totals = authors.map(() => 0);
  const series: CrownSeries[] = authors.map((author) => ({ author, stops: [] }));
  for (const { ranking, reference } of parts) {
    const won = authors.map((author) => {
      const entry = ranking.find((r) => r.author.name === author.name);
      return entry ? crownsOver(entry.review, reference?.review) : [];
    });
    won.forEach((criteria, a) => (totals[a]! += criteria.length));
    authors.forEach((_, a) => {
      const same = authors.flatMap((__, b) => (totals[b] === totals[a] ? [b] : []));
      series[a]!.stops.push({ won: won[a]!, total: totals[a]!, spread: same.indexOf(a) - (same.length - 1) / 2 });
    });
  }
  return series;
}
