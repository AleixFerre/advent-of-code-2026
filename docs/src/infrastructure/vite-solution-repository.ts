/**
 * `SolutionRepository` reading the solutions straight from the repo:
 *
 *   ../day-N/dayN.ts    -> part 1
 *   ../day-N/dayN-2.ts  -> part 2
 *
 * Loaders are lazy, so pages that never ask for the code don't pull it in.
 */
import type { SolutionFile, SolutionRepository } from "../application/ports";
import type { Part } from "../domain/day";

const loaders = import.meta.glob<string>("../../../day-*/day*.ts", { query: "?raw", import: "default" });

const byKey = new Map<string, { name: string; load: () => Promise<string> }>();
for (const [path, load] of Object.entries(loaders)) {
  const match = /day-(\d+)\/(day(\d+)(-2)?\.ts)$/.exec(path);
  if (!match || match[1] !== match[3]) continue;
  const part: Part = match[4] ? 2 : 1;
  byKey.set(`${Number(match[1])}:${part}`, { name: match[2]!, load });
}

export const viteSolutionRepository: SolutionRepository = {
  async load(day, part): Promise<SolutionFile | undefined> {
    const entry = byKey.get(`${day}:${part}`);
    if (!entry) return undefined;
    return { name: entry.name, source: (await entry.load()).replace(/\r\n/g, "\n") };
  },
};
