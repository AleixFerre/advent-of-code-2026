// Reference solution
/**
 * Broadcast mode turns each area into a tiny deterministic machine: its
 * robots' positions are the state, and U/D/L/R move them all. A region is all
 * those machines driven by the same instruction stream, so the answer is a
 * shortest path in their product, which is far too big to explore blindly.
 *
 * A* tames it. Every instruction moves each machine one step at most, so the
 * exact distance-to-sheltered of any single machine, or of any pair of
 * machines run together, is a lower bound for the whole region. Those
 * distances come from small backward BFSes, and the largest of them steers
 * the search almost straight to the answer.
 */
export async function day10_2_reference() {
  const input = await Bun.file("day-10/input.txt").text();
  console.log(solve(input).toString());
}

const UP = 0, DOWN = 1, LEFT = 2, RIGHT = 3;
const DIRECTIONS = [UP, DOWN, LEFT, RIGHT];
const UNREACHABLE = -1;
/** Pairs of machines whose joint state space is bigger than this only get the single-machine bound. */
const PAIR_TABLE_LIMIT = 1 << 22;

interface Region {
  grid: string[];
  width: number;
}

/** One area's robots under broadcast: `next[state * 4 + direction]`, and which states have every robot sheltered. */
interface Machine {
  size: number;
  next: Int32Array;
  sheltered: boolean[];
}

/** A bigint product: on bigger maps it outgrows the integers a double holds exactly. */
function solve(input: string): bigint {
  return input
    .split("\n\n")
    .map((block) => BigInt(fewestBroadcasts(block.split("\n"))))
    .reduce((product, count) => product * count, 1n);
}

function fewestBroadcasts(grid: string[]): number {
  const region = { grid, width: grid[0].length };
  const machines = areasWithRobots(region).map((robots) => buildMachine(region, robots));
  const singleBounds = machines.map(distancesToSheltered);
  const pairBounds = machines.flatMap((first, i) =>
    machines.slice(i + 1).flatMap((second, offset) =>
      first.size * second.size <= PAIR_TABLE_LIMIT ? [{ i, j: i + 1 + offset, table: pairDistancesToSheltered(first, second) }] : [],
    ),
  );

  const lowerBound = (states: number[]): number => {
    let bound = 0;
    for (let i = 0; i < singleBounds.length; i++) {
      const distance = singleBounds[i][states[i]];
      if (distance === UNREACHABLE) return Infinity;
      bound = Math.max(bound, distance);
    }
    for (const { i, j, table } of pairBounds) {
      const distance = table[states[i] * machines[j].size + states[j]];
      if (distance === UNREACHABLE) return Infinity;
      bound = Math.max(bound, distance);
    }
    return bound;
  };

  return aStar(machines, lowerBound);
}

/** A* over the machines' joint state; the bound is consistent, so the first sheltered state popped is optimal. */
function aStar(machines: Machine[], lowerBound: (states: number[]) => number): number {
  const keyOf = jointKey(machines);
  const start = machines.map(() => 0);
  const bestSteps = new Map<number | string, number>([[keyOf(start), 0]]);
  // Unit steps keep every priority a small integer: a bucket per f = steps + bound.
  const buckets: { states: number[]; steps: number }[][] = [];
  buckets[lowerBound(start)] = [{ states: start, steps: 0 }];

  for (let f = 0; f < buckets.length; f++) {
    const bucket = buckets[f];
    while (bucket?.length) {
      const { states, steps } = bucket.pop()!;
      if (bestSteps.get(keyOf(states))! < steps) continue;
      if (states.every((state, i) => machines[i].sheltered[state])) return steps;
      for (const direction of DIRECTIONS) {
        const nextStates = states.map((state, i) => machines[i].next[state * 4 + direction]);
        const key = keyOf(nextStates);
        if ((bestSteps.get(key) ?? Infinity) <= steps + 1) continue;
        const bound = lowerBound(nextStates);
        if (bound === Infinity) continue;
        bestSteps.set(key, steps + 1);
        (buckets[steps + 1 + bound] ??= []).push({ states: nextStates, steps: steps + 1 });
      }
    }
  }
  throw new Error("These robots can never all be sheltered at once");
}

/** A mixed-radix number while the joint state space fits in a double, a string past that. */
function jointKey(machines: Machine[]): (states: number[]) => number | string {
  const jointSize = machines.reduce((product, machine) => product * machine.size, 1);
  if (jointSize > Number.MAX_SAFE_INTEGER) return (states) => states.join(",");
  return (states) => states.reduce((key, state, i) => key * machines[i].size + state, 0);
}

/** The robots of each connected area, as cell indices (row * width + column). */
function areasWithRobots(region: Region): number[][] {
  const area = new Int32Array(region.grid.length * region.width).fill(-1);
  const robotsByArea: number[][] = [];
  for (let cell = 0; cell < area.length; cell++) {
    if (tileAt(region, cell) !== "@" || area[cell] !== -1) continue;
    const robots: number[] = [];
    const stack = [cell];
    area[cell] = robotsByArea.length;
    while (stack.length > 0) {
      const current = stack.pop()!;
      if (tileAt(region, current) === "@") robots.push(current);
      for (const direction of DIRECTIONS) {
        const neighbor = step(region, current, direction);
        if (neighbor !== current && area[neighbor] === -1) {
          area[neighbor] = robotsByArea.length;
          stack.push(neighbor);
        }
      }
    }
    robotsByArea.push(robots.sort((a, b) => a - b));
  }
  return robotsByArea;
}

/** Enumerates the area's reachable robot layouts; state 0 is the starting one. */
function buildMachine(region: Region, startRobots: number[]): Machine {
  const layouts = [startRobots];
  const indexOf = new Map([[startRobots.join(","), 0]]);
  const next: number[] = [];
  for (let state = 0; state < layouts.length; state++) {
    for (const direction of DIRECTIONS) {
      const moved = broadcast(region, layouts[state], direction);
      const key = moved.join(",");
      let target = indexOf.get(key);
      if (target === undefined) {
        target = layouts.length;
        indexOf.set(key, target);
        layouts.push(moved);
      }
      next.push(target);
    }
  }
  return {
    size: layouts.length,
    next: Int32Array.from(next),
    sheltered: layouts.map((robots) => robots.every((cell) => tileAt(region, cell) === "S")),
  };
}

/**
 * Moves every robot that can. Robots are handled front first, so one following
 * another in a line moves into the cell its leader just left; robots are
 * interchangeable, so the layout is kept sorted.
 */
function broadcast(region: Region, robots: number[], direction: number): number[] {
  const occupied = new Set(robots);
  const frontFirst = direction === UP || direction === LEFT ? robots : robots.toReversed();
  for (const robot of frontFirst) {
    const target = step(region, robot, direction);
    if (!occupied.has(target)) {
      occupied.delete(robot);
      occupied.add(target);
    }
  }
  return [...occupied].sort((a, b) => a - b);
}

/** The cell one step away, or the same cell when a crystal or the map's edge is in the way. */
function step({ grid, width }: Region, cell: number, direction: number): number {
  const row = Math.floor(cell / width);
  const column = cell % width;
  const [nextRow, nextColumn] =
    direction === UP ? [row - 1, column]
    : direction === DOWN ? [row + 1, column]
    : direction === LEFT ? [row, column - 1]
    : [row, column + 1];
  const tile = grid[nextRow]?.[nextColumn];
  return tile === undefined || tile === "#" ? cell : nextRow * width + nextColumn;
}

function tileAt({ grid, width }: Region, cell: number): string {
  return grid[Math.floor(cell / width)][cell % width];
}

/** Backward BFS from the sheltered states: how many instructions this machine alone still needs. */
function distancesToSheltered(machine: Machine): Int32Array {
  const previous = predecessors(machine);
  const distance = new Int32Array(machine.size).fill(UNREACHABLE);
  const queue = new Int32Array(machine.size);
  let tail = 0;
  for (let state = 0; state < machine.size; state++) {
    if (machine.sheltered[state]) {
      distance[state] = 0;
      queue[tail++] = state;
    }
  }
  for (let head = 0; head < tail; head++) {
    const state = queue[head];
    for (let slot = state * 4; slot < state * 4 + 4; slot++) {
      for (let p = previous.start[slot]; p < previous.start[slot + 1]; p++) {
        const before = previous.states[p];
        if (distance[before] !== UNREACHABLE) continue;
        distance[before] = distance[state] + 1;
        queue[tail++] = before;
      }
    }
  }
  return distance;
}

/** The same backward BFS on two machines run together, indexed by `a * second.size + b`. */
function pairDistancesToSheltered(first: Machine, second: Machine): Int32Array {
  const previousFirst = predecessors(first);
  const previousSecond = predecessors(second);
  const distance = new Int32Array(first.size * second.size).fill(UNREACHABLE);
  const queue = new Int32Array(first.size * second.size);
  let tail = 0;
  for (let a = 0; a < first.size; a++) {
    if (!first.sheltered[a]) continue;
    for (let b = 0; b < second.size; b++) {
      if (!second.sheltered[b]) continue;
      distance[a * second.size + b] = 0;
      queue[tail++] = a * second.size + b;
    }
  }
  for (let head = 0; head < tail; head++) {
    const pair = queue[head];
    const a = Math.floor(pair / second.size);
    const b = pair - a * second.size;
    for (let direction = 0; direction < 4; direction++) {
      const slotA = a * 4 + direction;
      const slotB = b * 4 + direction;
      for (let pa = previousFirst.start[slotA]; pa < previousFirst.start[slotA + 1]; pa++) {
        const row = previousFirst.states[pa] * second.size;
        for (let pb = previousSecond.start[slotB]; pb < previousSecond.start[slotB + 1]; pb++) {
          const before = row + previousSecond.states[pb];
          if (distance[before] !== UNREACHABLE) continue;
          distance[before] = distance[pair] + 1;
          queue[tail++] = before;
        }
      }
    }
  }
  return distance;
}

/**
 * The machine's moves reversed, flattened for speed: the states that a
 * direction sends to `state` are `states[start[state * 4 + direction] ..
 * start[state * 4 + direction + 1]]`.
 */
function predecessors(machine: Machine): { start: Int32Array; states: Int32Array } {
  const start = new Int32Array(machine.size * 4 + 1);
  for (let slot = 0; slot < machine.size * 4; slot++) start[machine.next[slot] * 4 + (slot % 4) + 1]++;
  for (let slot = 0; slot < machine.size * 4; slot++) start[slot + 1] += start[slot];
  const filled = start.slice(0, -1);
  const states = new Int32Array(machine.size * 4);
  for (let slot = 0; slot < machine.size * 4; slot++) states[filled[machine.next[slot] * 4 + (slot % 4)]++] = Math.floor(slot / 4);
  return { start, states };
}
