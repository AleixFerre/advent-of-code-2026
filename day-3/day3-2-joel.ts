export async function day3_2_alt2() {
  // Credits to Joel @Apolok99 (ported from Java). His version counts every square four
  // times, once from each side, and divides by 4; this one counts it once.
  const path = 'day-3/input.txt';
  const grid = (await Bun.file(path).text()).split('\n');

  const rows = grid.length;
  const has = (r: number, c: number) => grid[r]?.[c] === '#';

  // Trees in reading order, and the index of the first tree of each row.
  const trees: [number, number][] = [];
  const rowStart: number[] = [];
  for (let r = 0; r < rows; r++) {
    rowStart.push(trees.length);
    for (let c = 0; c < grid[r].length; c++) {
      if (grid[r][c] === '#') trees.push([r, c]);
    }
  }
  rowStart.push(trees.length);

  let count = 0;

  // A is the square's first corner in reading order (top, then left) and B the
  // next one going round. Then B and D come after A only if B is below A
  // (dr > 0) and not to its right (dc <= 0): every square is found once.
  for (let i = 0; i < trees.length; i++) {
    const [ar, ac] = trees[i];
    for (let j = rowStart[ar + 1]; j < trees.length; j++) {
      const [br, bc] = trees[j];

      // AB = (dr, dc); turning it 90° gives (-dc, dr).
      // The other two corners are C = B + (-dc, dr) and D = A + (-dc, dr).
      const dr = br - ar;
      const dc = bc - ac;
      if (dc > 0) continue;
      if (has(br - dc, bc + dr) && has(ar - dc, ac + dr)) {
        count++;
      }
    }
  }

  console.log(count);
}
