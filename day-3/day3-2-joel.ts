class Point {
  r: number;
  c: number;

  constructor(r: number, c: number) {
    this.r = r;
    this.c = c;
  }

  equals(o: unknown): boolean {
    if (this === o) return true;
    if (!(o instanceof Point)) return false;
    const point = o;
    return this.r === point.r && this.c === point.c;
  }

  hashCode(): number {
    return objectsHash(this.r, this.c);
  }
}

export async function day3_2_alt2() {
  // Credits to Joel @Apolok99 (ported from Java)
  const fileName = 'day-3/input.txt';
  try {
    const grid = await readGridFromFile(fileName);

    // No null check, as in his main: an empty file crashes in countAllOrientedSquares.
    const totalSquares = countAllOrientedSquares(grid!);
    console.log('Number of squares found (including rotated ones): ' + totalSquares);

  } catch (e) {
    // Only `catch (IOException e)`: anything else propagates.
    if (!isIOException(e)) throw e;
    console.error('Error reading the file: ' + (e as Error).message);
  }
}

async function readGridFromFile(fileName: string): Promise<string[][] | null> {
  const lines = readAllLines(await Bun.file(fileName).text());
  if (lines.length === 0) return null;
  const rows = lines.length;
  const cols = lines[0].length;
  // `new char[rows][cols]`: zero-filled rows, each replaced right after.
  const grid: string[][] = Array.from({ length: rows }, () => new Array<string>(cols).fill('\0'));
  for (let i = 0; i < rows; i++) {
    grid[i] = lines[i].split(''); // toCharArray()
  }
  return grid;
}

function countAllOrientedSquares(grid: string[][]): number {
  const trees: Point[] = [];
  const treeSet = new HashSet<Point>();

  const rows = grid.length;
  const cols = grid[0].length;

  // Identify all tree positions and store them in a Set for quick searching
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (grid[r][c] === '#') {
        const p = new Point(r, c);
        trees.push(p);
        treeSet.add(p);
      }
    }
  }

  let count = 0;

  // Iterate through each pair of trees (A, B), assuming they are adjacent vertices
  for (let i = 0; i < trees.length; i++) {
    for (let j = 0; j < trees.length; j++) {
      if (i === j) continue;

      const A = trees[i];
      const B = trees[j];

      // Vector AB = (dr, dc)
      const dr = B.r - A.r;
      const dc = B.c - A.c;

      /*
       * To form a square, the next vector, BC, must be perpendicular to AB
       * and be the same length. 90° rotation: (dr, dc) -> (-dc, dr)
       * C = B + (-dc, dr) = (B.r - dc, B.c + dr)
       * D = A + (-dc, dr) = (A.r - dc, A.c + dr)
       */
      const C = new Point(B.r - dc, B.c + dr);
      const D = new Point(A.r - dc, A.c + dr);

      // If the other two corners exist in our set of trees, we have found a square
      if (treeSet.contains(C) && treeSet.contains(D)) {
        count++;
      }
    }
  }

  /*
   *  Each square will be counted exactly 4 times.
   *  For example, for a square with vertices ABCD, we'll find it when the pairs are: (A, B), (B, C), (C, D), and (D, A).
   */
  return Math.trunc(count / 4); // int division
}

/** `Objects.hash(r, c)`: the varargs array's `Arrays.hashCode`, 31 * (31 * 1 + r) + c in 32-bit ints. */
function objectsHash(...values: number[]): number {
  let result = 1;
  for (const value of values) result = (Math.imul(31, result) + value) | 0;
  return result;
}

/** `HashSet`: entries bucketed by `hashCode()`, then told apart with `equals`, as Java's does. */
class HashSet<T extends { equals(o: unknown): boolean; hashCode(): number }> {
  private readonly buckets = new Map<number, T[]>();

  add(item: T): boolean {
    const hash = item.hashCode();
    const bucket = this.buckets.get(hash);
    if (!bucket) {
      this.buckets.set(hash, [item]);
      return true;
    }
    if (bucket.some((other) => other.equals(item))) return false;
    bucket.push(item);
    return true;
  }

  contains(item: T): boolean {
    return this.buckets.get(item.hashCode())?.some((other) => other.equals(item)) ?? false;
  }
}

/** `Files.readAllLines`: lines split on \n, \r or \r\n, with no empty one after a final line break. */
function readAllLines(text: string): string[] {
  const lines = text.split(/\r\n|\r|\n/);
  if (lines.at(-1) === '') lines.pop();
  return lines;
}

/** A failed read (Bun's errors carry a code like ENOENT), Java's `IOException`. */
function isIOException(e: unknown): boolean {
  return typeof (e as { code?: unknown } | null)?.code === 'string';
}
