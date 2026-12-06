export async function day6_2() {
  const path = 'day-6/input.txt';
  const input = (await Bun.file(path).text())
    .split('\n')
    .map(l => l.split('-'));

  const lights = new Map<number, Set<number>>();

  for (const line of input) {
    const connections = line[1].split(',').map(p => Number(p));
    const current = Number(line[0]);
    addOrCreateConnection(lights, current, connections);

    // Make it bidirectional
    for (const connection of connections) {
      addOrCreateConnection(lights, connection, [current]);
    }
  }

  const grid = buildGrid(lights);

  const position1 = findPosition(grid, 1);
  const position2 = findPosition(grid, 2);
  const position3 = findPosition(grid, 3);
  const position2026 = findPosition(grid, 2026);

  console.log(position1, position2, position3, position2026);

  // Since here I continued with maths. I don't have the capability to come up with a general solution
  // for it via code. It's impossibe to do it in 24h for both parts for me. See the images attached.
}

function findPosition(grid: number[][], findNumber: number): [number, number] {
  for (let i = 0; i < grid.length; i++) {
    for (let j = 0; j < grid[i].length; j++) {
      if (grid[i][j] === findNumber) return [i, j];
    }
  }
  throw new Error('Number not found!');
}

function buildGrid(lights: Map<number, Set<number>>): number[][] {
  const boxSide = Math.sqrt(lights.size);

  const grid: number[][] = Array.from({ length: boxSide }, () =>
    new Array(boxSide).fill(0)
  );

  const startingEdge = lights
    .entries()
    .filter(l => l[1].size === 2)
    .toArray()[0];

  const placed = new Set<number>();

  // The corner goes top-left, and one of its two neighbours starts the first row
  let i = 0;
  let j = 0;
  place(grid, placed, i, j, startingEdge[0]);
  place(grid, placed, i, j + 1, startingEdge[1].values().next().value!);

  // First row: walk along the border. The next light is the unplaced
  // neighbour that is not interior (interior lights have 4 connections)
  for (j = 2; j < boxSide; j++) {
    const next = lights
      .get(grid[i][j - 1])!
      .values()
      .find(l => !placed.has(l) && lights.get(l)!.size < 4)!;
    place(grid, placed, i, j, next);
  }

  // Every other row: once the row above is placed, the light below
  // grid[i - 1][j] is its only neighbour that is not placed yet
  for (i = 1; i < boxSide; i++) {
    for (j = 0; j < boxSide; j++) {
      const below = lights
        .get(grid[i - 1][j])!
        .values()
        .find(l => !placed.has(l))!;
      place(grid, placed, i, j, below);
    }
  }

  return grid;
}

function addOrCreateConnection(
  map: Map<number, Set<number>>,
  key: number,
  valuesToAdd: number[]
): void {
  if (!map.has(key)) map.set(key, new Set());

  for (const value of valuesToAdd) {
    map.get(key)!.add(value);
  }
}

function place(
  grid: number[][],
  placed: Set<number>,
  i: number,
  j: number,
  light: number
): void {
  grid[i][j] = light;
  placed.add(light);
}
