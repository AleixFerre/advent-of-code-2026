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
 * Every square, tilted or not, has one top corner A (the left one if two are
 * level), and next to it one corner B lower down and not to its right. Turning
 * the side AB = (dr, dc) by 90° gives the other side, (-dc, dr), which leads to
 * the last two corners: C = B + (-dc, dr) and D = A + (-dc, dr).
 *
 * So each square is found once, from its own A and B: no dividing by 4. Trees
 * come in reading order, so each B after A is at least as far down as the one
 * before it: once D falls off the right edge, no later B can bring it back.
 */
export async function day3_2_reference() {
  const { trees, cols, isTree } = parseForest(await Bun.file('day-3/input.txt').text());

  let count = 0;
  for (let i = 0; i < trees.length; i++) {
    const a = trees[i];
    for (let j = i + 1; j < trees.length; j++) {
      const b = trees[j];
      const dr = b.row - a.row;
      const dc = b.col - a.col;
      if (a.col + dr >= cols) break;
      if (dr === 0 || dc > 0) continue;
      if (isTree(b.row - dc, b.col + dr) && isTree(a.row - dc, a.col + dr)) count++;
    }
  }

  console.log(count);
}
