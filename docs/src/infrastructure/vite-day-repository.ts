/**
 * `DayRepository` backed by `import.meta.glob`, so adding a day never
 * requires touching shared code:
 *
 *   src/days/day-XX/meta.ts           -> registers the day (required)
 *   src/days/day-XX/visualization.ts  -> canvas code (optional, lazy-loaded)
 *
 * The full input comes from the repo (`../day-N/input.txt`, git-ignored) and
 * only in `astro dev`: it is never bundled into production builds.
 */
import type { DayRepository } from "../application/ports";
import type { DayMeta } from "../domain/day";
import type { DayVisualization } from "../domain/visualization";

type Loader<T> = () => Promise<T>;

const metaModules = import.meta.glob<DayMeta>("../days/day-*/meta.ts", {
  eager: true,
  import: "default",
});
const vizLoaders = import.meta.glob<DayVisualization>("../days/day-*/visualization.ts", {
  import: "default",
});
const repoInputLoaders: Record<string, Loader<string>> = import.meta.env.DEV
  ? import.meta.glob<string>("../../../day-*/input.txt", { query: "?raw", import: "default" })
  : {};

function dayFromPath(path: string): number {
  const match = /day-(\d+)\//.exec(path);
  if (!match) throw new Error(`Cannot infer day number from "${path}"`);
  return Number(match[1]);
}

function byDay<T>(modules: Record<string, T>): Map<number, T> {
  return new Map(Object.entries(modules).map(([path, mod]) => [dayFromPath(path), mod]));
}

const metaByDay = byDay(metaModules);
const vizByDay = byDay(vizLoaders);
const inputByDay = byDay(repoInputLoaders);

export const viteDayRepository: DayRepository = {
  list() {
    return [...metaByDay].map(([number, meta]) => ({
      number,
      meta,
      assets: { hasVisualization: vizByDay.has(number) },
    }));
  },

  async loadVisualization(day) {
    return vizByDay.get(day)?.();
  },

  async loadInput(day) {
    return inputByDay.get(day)?.();
  },
};
