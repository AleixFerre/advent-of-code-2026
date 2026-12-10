/**
 * Random day 10 inputs shaped like the real one: a few regions separated by
 * blank lines, each a row of square (2k+1)×(2k+1) perfect mazes that share
 * their wall columns. Every maze holds one robot `@` in its top-left open cell
 * and one shelter `S` in its bottom-right one. As in the real input, the
 * regions with bigger mazes have fewer of them; the mazes are smaller than the
 * real ones (k from 2 to 5), so every file's search stays quick in a browser.
 * The mazes are carved by a depth-first backtracker, which gives the real
 * input's long corridors and few dead ends. No trailing newline.
 */
import { defineGenerator } from "../../domain/input";
import type { Rng } from "../../domain/random";

export const SHAPE = {
  regions: { min: 3, max: 5 },
  k: { min: 2, max: 5 },
  /** How many mazes a region of each k holds: fewer as they grow. */
  mazes: { 2: { min: 4, max: 8 }, 3: { min: 3, max: 6 }, 4: { min: 2, max: 4 }, 5: { min: 2, max: 3 } } as Record<number, { min: number; max: number }>,
} as const;

/** One (2k+1)-square perfect maze as rows of `#` and `.`, carved from a random cell. */
export function carveMaze(rng: Rng, k: number): string[][] {
  const size = 2 * k + 1;
  const grid = Array.from({ length: size }, () => Array<string>(size).fill("#"));
  const seen = Array.from({ length: k }, () => Array<boolean>(k).fill(false));
  const start: [number, number] = [rng.int(0, k - 1), rng.int(0, k - 1)];
  const stack: [number, number][] = [start];
  seen[start[0]]![start[1]] = true;
  grid[2 * start[0] + 1]![2 * start[1] + 1] = ".";
  while (stack.length > 0) {
    const [r, c] = stack[stack.length - 1]!;
    const open = ([[-1, 0], [1, 0], [0, -1], [0, 1]] as const).filter(([dr, dc]) => {
      const nr = r + dr;
      const nc = c + dc;
      return nr >= 0 && nc >= 0 && nr < k && nc < k && !seen[nr]![nc];
    });
    if (open.length === 0) {
      stack.pop();
      continue;
    }
    const [dr, dc] = open[rng.int(0, open.length - 1)]!;
    const nr = r + dr;
    const nc = c + dc;
    seen[nr]![nc] = true;
    grid[2 * r + 1 + dr]![2 * c + 1 + dc] = ".";
    grid[2 * nr + 1]![2 * nc + 1] = ".";
    stack.push([nr, nc]);
  }
  grid[1]![1] = "@";
  grid[size - 2]![size - 2] = "S";
  return grid;
}

/** A region: `count` mazes side by side, each sharing its right wall with the next one's left. */
export function region(rng: Rng, k: number, count: number): string {
  const size = 2 * k + 1;
  const rows = Array.from({ length: size }, () => "");
  for (let m = 0; m < count; m++) {
    const maze = carveMaze(rng, k);
    for (let r = 0; r < size; r++) rows[r] += (m === 0 ? maze[r]! : maze[r]!.slice(1)).join("");
  }
  return rows.join("\n");
}

export function randomPuzzle(rng: Rng): string {
  const regions = rng.int(SHAPE.regions.min, SHAPE.regions.max);
  return Array.from({ length: regions }, () => {
    const k = rng.int(SHAPE.k.min, SHAPE.k.max);
    const { min, max } = SHAPE.mazes[k]!;
    return region(rng, k, rng.int(min, max));
  }).join("\n\n");
}

export default defineGenerator(randomPuzzle);
