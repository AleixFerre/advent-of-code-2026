/**
 * `SolutionRepository` reading the solutions straight from the repo:
 *
 *   ../day-N/dayN-P-A.ts     -> day N, part P (1 or 2), by author A
 *
 *   ../day-N/dayN-1-aleix.ts      -> part 1, the owner's: the main solution
 *   ../day-N/dayN-2-arnau.ts      -> part 2, alternative "arnau"
 *   ../day-N/dayN-2-reference.ts  -> part 2, alternative "reference"
 *
 * A file's variant is its author's lower-case first name (see `authorSlug`),
 * except the owner's, which is the main solution and has none.
 *
 * A solution written in Java sits next to its TypeScript port with the same
 * name (dayN-2-joel.java beside dayN-2-joel.ts): the site shows the Java, the
 * original, while the runner keeps using the port. The port's credits line
 * names its author, so the Java needs none.
 *
 * Each file's author comes from its credits line (see `authorOf`).
 *
 * Loaders are lazy, so pages that never ask for the code don't pull it in.
 */
import type { SolutionFile, SolutionLanguage, SolutionRepository } from "../application/ports";
import { authorOf, OWNER } from "../domain/author";
import type { Part } from "../domain/day";

const loaders = import.meta.glob<string>("../../../day-*/day*.{ts,java}", { query: "?raw", import: "default" });

interface Entry {
  name: string;
  variant?: string;
  lang: SolutionLanguage;
  load: () => Promise<string>;
  /** The TypeScript port of a Java solution: where its credits line is. */
  port?: () => Promise<string>;
}

/** Entries by `day:part`, the main solution first and then the alternatives by name. */
const byKey = new Map<string, Entry[]>();
for (const [path, load] of Object.entries(loaders)) {
  const match = /day-(\d+)\/(day(\d+)-([12])-([a-z][\w-]*)\.(ts|java))$/i.exec(path);
  if (!match || match[1] !== match[3]) continue;
  const part = Number(match[4]) as Part;
  const key = `${Number(match[1])}:${part}`;
  const entries = byKey.get(key) ?? [];
  const author = match[5]!.toLowerCase();
  const variant = author === OWNER.name.toLowerCase() ? undefined : author;
  const lang = match[6]!.toLowerCase() as SolutionLanguage;
  const twin = entries.find((entry) => entry.variant === variant);
  // One entry per variant: the Java original wins over its TypeScript port.
  if (!twin) entries.push({ name: match[2]!, variant, lang, load });
  else if (lang === "java") Object.assign(twin, { name: match[2]!, lang, load, port: twin.load });
  else twin.port = load;
  byKey.set(key, entries);
}
for (const entries of byKey.values()) {
  entries.sort((a, b) => (a.variant === undefined ? -1 : b.variant === undefined ? 1 : a.variant.localeCompare(b.variant)));
}

async function read(entry: Entry): Promise<SolutionFile> {
  const source = (await entry.load()).replace(/\r\n/g, "\n");
  const credits = entry.lang === "java" && entry.port ? await entry.port() : source;
  return {
    name: entry.name,
    ...(entry.variant ? { variant: entry.variant } : {}),
    lang: entry.lang,
    author: authorOf(credits),
    source,
  };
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
