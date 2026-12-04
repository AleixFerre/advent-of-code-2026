export async function day3_alt2() {
  // Credits to Joel @Apolok99 (ported from Java)
  const fileName = 'day-3/input.txt';
  try {
    const grid = await readGridFromFile(fileName);

    if (grid == null || grid.length === 0) {
      console.log('File is empty.');
      return;
    }

    const totalSquares = countCornerSquares(grid);

    console.log('Squares founded: ' + totalSquares);

  } catch (e) {
    // Only `catch (IOException e)`: anything else propagates.
    if (!isIOException(e)) throw e;
    console.error('Error reading the file.' + (e as Error).message);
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

function countCornerSquares(grid: string[][]): number {
  let count = 0;
  const rows = grid.length;
  const cols = grid[0].length;

  // start top-left corner
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (grid[r][c] === '#') {
        const maxDist = Math.min(rows - r, cols - c);
        for (let k = 1; k < maxDist; k++) {
          if (grid[r][c + k] === '#' &&  // top-left
              grid[r + k][c] === '#' && // bottom-left
              grid[r + k][c + k] === '#') // bottom-rigth
          {

            count++;
          }
        }
      }
    }
  }
  return count;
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
