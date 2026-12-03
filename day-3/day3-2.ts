export async function day3_2() {
  const path = 'day-3/input.txt';
  const table = (await Bun.file(path).text()).split('\n');

  let total = 0;

  for (let i = 0; i < table.length - 1; i++) {
    for (let j = 0; j < table[i].length - 1; j++) {
      if (!isPoint(table, i, j)) continue;
      for (let size = 1; size < table[i].length; size++) {
        for (let rotation = -size; rotation < size; rotation++) {
          if (makesSquare(table, i, j, size, rotation)) {
            total++;
          }
        }
      }
    }
  }

  console.log(total);
}

function isPoint(table: string[], row: number, col: number): boolean {
  return table[row]?.[col] === '#';
}

function makesSquare(
  table: string[],
  row: number,
  col: number,
  size: number,
  rotation: number
): boolean {
  return (
    isPoint(table, row + rotation, col + size) &&
    isPoint(table, row + size, col - rotation) &&
    isPoint(table, row + size + rotation, col + size - rotation)
  );
}
