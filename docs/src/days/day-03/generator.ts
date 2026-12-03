/**
 * Random day 3 inputs shaped like the real one: a 141 × 141 grid of `.` with
 * exactly 1,544 `#` (about 8 %), no trailing newline. The real points aren't
 * spread evenly: some regions are about twice as dense as others, so the
 * points are drawn from a smooth density made of a few random blobs over a
 * flat floor.
 */
import { defineGenerator } from "../../domain/input";

export const SHAPE = {
  rows: 141,
  cols: 141,
  points: 1544,
  /** Blobs of extra density, and their radius range in cells. */
  blobs: { min: 3, max: 5, radiusMin: 18, radiusMax: 45 },
} as const;

export default defineGenerator((rng) => {
  const { rows, cols, points, blobs } = SHAPE;

  const centers = Array.from({ length: rng.int(blobs.min, blobs.max) }, () => ({
    row: rng.next() * rows,
    col: rng.next() * cols,
    radius: blobs.radiusMin + rng.next() * (blobs.radiusMax - blobs.radiusMin),
    weight: 0.6 + rng.next() * 0.8,
  }));
  const density = (row: number, col: number) =>
    0.45 +
    centers.reduce((sum, b) => sum + b.weight * Math.exp(-((row - b.row) ** 2 + (col - b.col) ** 2) / (2 * b.radius ** 2)), 0);

  const weights = Array.from({ length: rows * cols }, (_, i) => density(Math.floor(i / cols), i % cols));
  const top = Math.max(...weights);

  // Rejection sampling without replacement: a free cell is kept with a chance
  // proportional to its density.
  const cells = new Uint8Array(rows * cols);
  let placed = 0;
  while (placed < points) {
    const i = rng.int(0, rows * cols - 1);
    if (cells[i] || rng.next() * top > weights[i]!) continue;
    cells[i] = 1;
    placed++;
  }

  return Array.from({ length: rows }, (_, row) =>
    Array.from({ length: cols }, (_, col) => (cells[row * cols + col] ? "#" : ".")).join(""),
  ).join("\n");
});
