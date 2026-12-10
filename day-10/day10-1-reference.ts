// Reference solution
/**
 * Robots are interchangeable, so the fewest instructions is the cheapest way
 * to pair each robot with its own shelter, paying the BFS distance between
 * them. Robots never cost extra moves by getting in each other's way: when
 * one robot's route runs into another, the two can swap roles (the blocker
 * walks on to the first one's shelter, the first one takes over the blocker's
 * route), which keeps the total the same. Areas don't connect, so each area is
 * its own assignment problem, solved with the Hungarian algorithm.
 */
export async function day10_reference() {
  const input = await Bun.file("day-10/input.txt").text();
  console.log(solve(input).toString());
}

interface Area {
  robots: number[];
  shelters: number[];
}

const UNREACHABLE = -1;

/** A bigint product: on bigger maps it outgrows the integers a double holds exactly. */
function solve(input: string): bigint {
  return input
    .split("\n\n")
    .map((block) => BigInt(fewestInstructions(block.split("\n"))))
    .reduce((product, count) => product * count, 1n);
}

function fewestInstructions(grid: string[]): number {
  const width = grid[0].length;
  let total = 0;
  for (const { robots, shelters } of areas(grid, width)) {
    const costs = robots.map((robot) => {
      const distance = distancesFrom(grid, width, robot);
      return shelters.map((shelter) => distance[shelter]);
    });
    total += cheapestAssignment(costs);
  }
  return total;
}

/**
 * The robots and shelters of each connected area that holds a robot, as cell
 * indices (row * width + column): every shelter of an area is in reach of its robots.
 */
function areas(grid: string[], width: number): Area[] {
  const seen = new Uint8Array(grid.length * width);
  const found: Area[] = [];
  grid.forEach((line, row) => {
    for (let column = 0; column < width; column++) {
      const cell = row * width + column;
      if (line[column] !== "@" || seen[cell]) continue;
      const area: Area = { robots: [], shelters: [] };
      const stack = [cell];
      seen[cell] = 1;
      while (stack.length > 0) {
        const current = stack.pop()!;
        const tile = grid[Math.floor(current / width)][current % width];
        if (tile === "@") area.robots.push(current);
        if (tile === "S") area.shelters.push(current);
        for (const neighbor of openNeighbors(grid, width, current)) {
          if (seen[neighbor]) continue;
          seen[neighbor] = 1;
          stack.push(neighbor);
        }
      }
      found.push(area);
    }
  });
  return found;
}

/** Plain BFS: other robots are ignored, since they never lengthen the total. */
function distancesFrom(grid: string[], width: number, start: number): Int32Array {
  const distance = new Int32Array(grid.length * width).fill(UNREACHABLE);
  distance[start] = 0;
  const queue = [start];
  for (const cell of queue) {
    for (const neighbor of openNeighbors(grid, width, cell)) {
      if (distance[neighbor] !== UNREACHABLE) continue;
      distance[neighbor] = distance[cell] + 1;
      queue.push(neighbor);
    }
  }
  return distance;
}

function openNeighbors(grid: string[], width: number, cell: number): number[] {
  const row = Math.floor(cell / width);
  const column = cell % width;
  const neighbors: number[] = [];
  for (const [nextRow, nextColumn] of [[row - 1, column], [row + 1, column], [row, column - 1], [row, column + 1]] as const) {
    const tile = grid[nextRow]?.[nextColumn];
    if (tile !== undefined && tile !== "#") neighbors.push(nextRow * width + nextColumn);
  }
  return neighbors;
}

/**
 * Hungarian algorithm (potentials form): the least total cost of giving each
 * row its own column, for `rows <= columns`. One robot and one shelter, the
 * usual case, falls straight out of the first pass.
 */
function cheapestAssignment(costs: number[][]): number {
  const rows = costs.length;
  const columns = costs[0].length;
  if (rows > columns) throw new Error("More robots than shelters in one area");
  // 1-based, with column 0 as the virtual column that seeds each augmenting path.
  const rowPotential = new Array<number>(rows + 1).fill(0);
  const columnPotential = new Array<number>(columns + 1).fill(0);
  const rowOfColumn = new Array<number>(columns + 1).fill(0);
  const previousColumn = new Array<number>(columns + 1).fill(0);

  for (let row = 1; row <= rows; row++) {
    rowOfColumn[0] = row;
    let column = 0;
    const slack = new Array<number>(columns + 1).fill(Infinity);
    const used = new Array<boolean>(columns + 1).fill(false);
    do {
      used[column] = true;
      const currentRow = rowOfColumn[column];
      let delta = Infinity;
      let nextColumn = 0;
      for (let candidate = 1; candidate <= columns; candidate++) {
        if (used[candidate]) continue;
        const reduced = costs[currentRow - 1][candidate - 1] - rowPotential[currentRow] - columnPotential[candidate];
        if (reduced < slack[candidate]) {
          slack[candidate] = reduced;
          previousColumn[candidate] = column;
        }
        if (slack[candidate] < delta) {
          delta = slack[candidate];
          nextColumn = candidate;
        }
      }
      for (let candidate = 0; candidate <= columns; candidate++) {
        if (used[candidate]) {
          rowPotential[rowOfColumn[candidate]] += delta;
          columnPotential[candidate] -= delta;
        } else {
          slack[candidate] -= delta;
        }
      }
      column = nextColumn;
    } while (rowOfColumn[column] !== 0);
    // Flip the augmenting path back to the virtual column.
    do {
      const before = previousColumn[column];
      rowOfColumn[column] = rowOfColumn[before];
      column = before;
    } while (column !== 0);
  }

  let total = 0;
  for (let column = 1; column <= columns; column++) {
    if (rowOfColumn[column] !== 0) total += costs[rowOfColumn[column] - 1][column - 1];
  }
  return total;
}
