/**
 * `SolutionRepository` reading the solutions straight from the repo:
 *
 *   ../day-N/dayN.ts         -> part 1
 *   ../day-N/dayN-2.ts       -> part 2
 *   ../day-N/dayN-2-alt.ts   -> part 2, alternative "alt" (any name works,
 *                               and part 1 can have them too: dayN-fast.ts)
 *
 * Each file's author comes from its credits line (see `authorOf`).
 *
 * Loaders are lazy, so pages that never ask for the code don't pull it in.
 */
import type { SolutionFile, SolutionRepository } from "../application/ports";
import { authorOf } from "../domain/author";
import type { Part } from "../domain/day";

const loaders = import.meta.glob<string>("../../../day-*/day*.ts", { query: "?raw", import: "default" });

interface Entry {
  name: string;
  variant?: string;
  load: () => Promise<string>;
}

/** Entries by `day:part`, the main solution first and then the alternatives by name. */
const byKey = new Map<string, Entry[]>();
for (const [path, load] of Object.entries(loaders)) {
  const match = /day-(\d+)\/(day(\d+)(-2)?(?:-([a-z][\w-]*))?\.ts)$/i.exec(path);
  if (!match || match[1] !== match[3]) continue;
  const part: Part = match[4] ? 2 : 1;
  const key = `${Number(match[1])}:${part}`;
  const entries = byKey.get(key) ?? [];
  entries.push({ name: match[2]!, variant: match[5], load });
  byKey.set(key, entries);
}
for (const entries of byKey.values()) {
  entries.sort((a, b) => (a.variant === undefined ? -1 : b.variant === undefined ? 1 : a.variant.localeCompare(b.variant)));
}

async function read(entry: Entry): Promise<SolutionFile> {
  const source = (await entry.load()).replace(/\r\n/g, "\n");
  return { name: entry.name, ...(entry.variant ? { variant: entry.variant } : {}), author: authorOf(source), source };
}

export const viteSolutionRepository: SolutionRepository = {
  async load(day, part) {
    const main = byKey.get(`${day}:${part}`)?.find((entry) => entry.variant === undefined);
    return main && read(main);
  },
  async loadAll(day, part) {
    return Promise.all((byKey.get(`${day}:${part}`) ?? []).map(read));
  },
};
