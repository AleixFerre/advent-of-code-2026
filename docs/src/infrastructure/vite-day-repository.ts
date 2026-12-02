/**
 * `DayRepository` backed by `import.meta.glob`, so adding a day never
 * requires touching shared code:
 *
 *   src/days/day-XX/meta.ts           -> registers the day (required)
 *   src/days/day-XX/visualization.ts  -> canvas code (optional, lazy-loaded)
 *   src/days/day-XX/generator.ts      -> random input generator (optional, lazy-loaded)
 *
 * The real inputs (`../day-N/input.txt`) are never read: the site only plays
 * samples and random inputs, so it can't spoil an answer.
 */
import type { DayRepository } from "../application/ports";
import type { DayMeta } from "../domain/day";
import type { InputGenerator } from "../domain/input";
import type { DayVisualization } from "../domain/visualization";

const metaModules = import.meta.glob<DayMeta>("../days/day-*/meta.ts", {
  eager: true,
  import: "default",
});
const vizLoaders = import.meta.glob<DayVisualization>("../days/day-*/visualization.ts", {
  import: "default",
});
const generatorLoaders = import.meta.glob<InputGenerator>("../days/day-*/generator.ts", {
  import: "default",
});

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
const generatorByDay = byDay(generatorLoaders);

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

  async loadGenerator(day) {
    return generatorByDay.get(day)?.();
  },
};
