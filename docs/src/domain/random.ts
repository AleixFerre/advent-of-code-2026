/**
 * Seeded pseudo-random numbers, so a generated input can be rebuilt from its
 * seed alone (shared links, reproducing a bug). Pure: no `Math.random`.
 */

export interface Rng {
  /** Uniform float in [0, 1). */
  next(): number;
  /** Uniform integer in [min, max], both included. */
  int(min: number, max: number): number;
  /** Shuffles `items` in place (Fisher–Yates) and returns it. */
  shuffle<T>(items: T[]): T[];
}

/** mulberry32: tiny, fast and good enough for puzzle-shaped noise. */
export function createRng(seed: number): Rng {
  let state = seed >>> 0;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
  const int = (min: number, max: number) => min + Math.floor(next() * (max - min + 1));
  return {
    next,
    int,
    shuffle(items) {
      for (let i = items.length - 1; i > 0; i--) {
        const j = int(0, i);
        [items[i], items[j]] = [items[j]!, items[i]!];
      }
      return items;
    },
  };
}

/** A seed as people see it: a few lowercase letters and digits, e.g. "k3x9q". */
export type Seed = string;

const SEED_PATTERN = /^[0-9a-z]{1,12}$/;
const SEED_LENGTH = 5;

/** The seed in `text` (e.g. a `?seed=` value), or undefined when it isn't one. */
export function parseSeed(text: string | null | undefined): Seed | undefined {
  const seed = text?.trim().toLowerCase();
  return seed && SEED_PATTERN.test(seed) ? seed : undefined;
}

/** A fresh seed; `random` returns floats in [0, 1) (e.g. `Math.random`). */
export function newSeed(random: () => number): Seed {
  let seed = "";
  for (let i = 0; i < SEED_LENGTH; i++) seed += Math.floor(random() * 36).toString(36);
  return seed;
}

/** The seed's text hashed to 32 bits (FNV-1a), to start an `Rng`. */
export function seedNumber(seed: Seed): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) hash = Math.imul(hash ^ seed.charCodeAt(i), 0x01000193);
  return hash >>> 0;
}
