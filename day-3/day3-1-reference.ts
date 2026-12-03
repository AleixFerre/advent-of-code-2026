// Reference solution

interface Tree {
  row: number;
  col: number;
}

interface Forest {
  /** Every tree, in reading order: by row, then by column. */
  trees: Tree[];
  /** Width of the map. */
  cols: number;
  /** Whether there is a tree at (row, col); false off the map. */
  isTree(row: number, col: number): boolean;
}

function parseForest(text: string): Forest {
  // A blank line (a trailing newline, say) has no trees and changes nothing.
  const lines = text.split(/\r?\n/);
  const trees: Tree[] = [];
  let cols = 0;
  lines.forEach((line, row) => {
    cols = Math.max(cols, line.length);
    for (let col = line.indexOf('#'); col !== -1; col = line.indexOf('#', col + 1)) trees.push({ row, col });
  });
  return { trees, cols, isTree: (row, col) => lines[row]?.[col] === '#' };
}

/*
 * Every square has one top-left corner A, and one tree B straight below it at
 * the same distance as the side. So for each pair of trees in a column, A
 * above B, only the two corners to their right are left to check.
 */
export async function day3_reference() {
  const forest = parseForest(await Bun.file('day-3/input.txt').text());
  const columns = Map.groupBy(forest.trees, (tree) => tree.col);

  let count = 0;
  for (const column of columns.values()) {
    for (let i = 0; i < column.length; i++) {
      const a = column[i];
      for (let j = i + 1; j < column.length; j++) {
        const b = column[j];
        const side = b.row - a.row;
        // The trees of a column come top to bottom: past the right edge, every later B is too.
        if (a.col + side >= forest.cols) break;
        if (forest.isTree(b.row, b.col + side) && forest.isTree(a.row, a.col + side)) count++;
      }
    }
  }

  console.log(count);
}
