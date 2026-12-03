export async function day3_alt2() {
  // Credits to Joel @Apolok99 (ported from Java)
  const fileName = 'day-3/input.txt';
  const grid = await readGridFromFile(fileName);

  if (grid.length === 0) {
    console.log('File is empty.');
    return;
  }

  const totalSquares = countCornerSquares(grid);
  console.log(totalSquares);
}

async function readGridFromFile(fileName: string): Promise<string[][]> {
  // Like Java's `readAllLines`: no empty line after the last newline.
  const lines = (await Bun.file(fileName).text()).split('\n');
  if (lines.at(-1) === '') lines.pop();
  return lines.map(line => line.split(''));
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
          if (
            grid[r][c + k] === '#' && // top-right
            grid[r + k][c] === '#' && // bottom-left
            grid[r + k][c + k] === '#' // bottom-right
          ) {
            count++;
          }
        }
      }
    }
  }
  return count;
}
