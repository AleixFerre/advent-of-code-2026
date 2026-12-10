import { MinPriorityQueue } from "@datastructures-js/priority-queue";
import { describe, expect, test } from "bun:test";
import { randomInput } from "../../domain/input";
import type { Seed } from "../../domain/random";
import generator, { SHAPE } from "./generator";
import { arnau1, arnau2, GOAL, NOT_TRIED, PUSHED, REJECTED, reference1, reference2, solve, variantOf } from "./model";
import sample from "./sample.txt?raw";

const generate = (seed: Seed) => randomInput(generator, seed).text;
const SEEDS = ["a", "k3x9q", "zzzzz", "00000", "hello", "q1w2e", "o", "4"];

// --- the solution files, minus the file reading, instrumented --------------------------------------------

/** `day10-1-arnau.ts`; `log` gets, per maze, the cells each `step` numbers (as `[r,c]`). */
function arnauPart1(text: string, log: string[][][]): number {
  const file = String(text).trim();
  const wall = "#";
  const Maping = { "#": -1, "@": -2, S: 0, ".": -3 } as const;
  const splitColumns = (laverinths: string): number[][][] => {
    const laverinthLines = laverinths.split("\n");
    const separations = [0];
    for (let i = 1; i < laverinthLines[1]!.length - 1; i++) {
      if (laverinthLines[1]![i] === wall) {
        if (!laverinthLines.find((line) => line[i] !== "#")) separations.push(i);
      }
    }
    separations.push(laverinthLines[1]!.length - 1);
    const separatedLaverinths: number[][][] = [];
    for (let i = 1; i < separations.length; i++) {
      separatedLaverinths[i - 1] = laverinthLines.map((s) =>
        s
          .slice(separations[i - 1], separations[i]! + 1)
          .split("")
          .map((s) => Maping[s as keyof typeof Maping]),
      );
    }
    return separatedLaverinths;
  };
  const nextSteps = (pos: [number, number]): [number, number][] => [
    [pos[0] - 1, pos[1]],
    [pos[0], pos[1] + 1],
    [pos[0] + 1, pos[1]],
    [pos[0], pos[1] - 1],
  ];
  const solveMaze = (laverinth: number[][]): number => {
    const levels: string[][] = [];
    log.push(levels);
    const candidates: [number, number][] = [[laverinth.length - 2, laverinth[0]!.length - 2]];
    const exit: [number, number] = [1, 1];
    let step = 0;
    while (laverinth[exit[0]]![exit[1]] === -2) {
      step++;
      const level: string[] = [];
      levels.push(level);
      [...candidates].forEach((candidate) => {
        candidates.shift();
        nextSteps(candidate).forEach((neighbour) => {
          const neighbourValue = laverinth[neighbour[0]]![neighbour[1]]!;
          if (neighbourValue !== -1 && (neighbourValue > step || neighbourValue < -1)) {
            laverinth[neighbour[0]]![neighbour[1]] = step;
            candidates.push(neighbour);
            level.push(`[${neighbour[0]},${neighbour[1]}]`);
          }
        });
      });
    }
    return step;
  };
  const input = file.split("\n\n");
  const maps = input.map((laverinths) => splitColumns(laverinths));
  return maps.reduce((mult, maps) => mult * maps.reduce((add, map) => solveMaze(map) + add, 0), 1);
}

/** `day10-1-reference.ts`; `log` gets each area's pop order and each robot's BFS order. */
function referencePart1(input: string, log: { order: number[]; bfs: number[][]; costs: number[][] }[]): string {
  const openNeighbors = (grid: string[], width: number, cell: number): number[] => {
    const row = Math.floor(cell / width);
    const column = cell % width;
    const neighbors: number[] = [];
    for (const [nextRow, nextColumn] of [
      [row - 1, column],
      [row + 1, column],
      [row, column - 1],
      [row, column + 1],
    ] as const) {
      const tile = grid[nextRow]?.[nextColumn];
      if (tile !== undefined && tile !== "#") neighbors.push(nextRow * width + nextColumn);
    }
    return neighbors;
  };
  const areas = (grid: string[], width: number) => {
    const seen = new Uint8Array(grid.length * width);
    const found: { robots: number[]; shelters: number[]; order: number[] }[] = [];
    grid.forEach((line, row) => {
      for (let column = 0; column < width; column++) {
        const cell = row * width + column;
        if (line[column] !== "@" || seen[cell]) continue;
        const area = { robots: [] as number[], shelters: [] as number[], order: [] as number[] };
        const stack = [cell];
        seen[cell] = 1;
        while (stack.length > 0) {
          const current = stack.pop()!;
          area.order.push(current);
          const tile = grid[Math.floor(current / width)]![current % width];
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
  };
  const distancesFrom = (grid: string[], width: number, start: number) => {
    const distance = new Int32Array(grid.length * width).fill(-1);
    distance[start] = 0;
    const queue = [start];
    for (const cell of queue) {
      for (const neighbor of openNeighbors(grid, width, cell)) {
        if (distance[neighbor] !== -1) continue;
        distance[neighbor] = distance[cell]! + 1;
        queue.push(neighbor);
      }
    }
    return { distance, queue };
  };
  // cheapestAssignment with one robot and one shelter, as the inputs have: the one cost.
  const fewestInstructions = (grid: string[]): number => {
    const width = grid[0]!.length;
    let total = 0;
    for (const { robots, shelters, order } of areas(grid, width)) {
      const entry = { order, bfs: [] as number[][], costs: [] as number[][] };
      log.push(entry);
      const costs = robots.map((robot) => {
        const { distance, queue } = distancesFrom(grid, width, robot);
        entry.bfs.push(queue);
        return shelters.map((shelter) => distance[shelter]!);
      });
      entry.costs = costs;
      expect(costs.length).toBe(1);
      expect(costs[0]!.length).toBe(1);
      total += costs[0]![0]!;
    }
    return total;
  };
  return input
    .split("\n\n")
    .map((block) => BigInt(fewestInstructions(block.split("\n"))))
    .reduce((product, count) => product * count, 1n)
    .toString();
}

interface ArnauState {
  positions: [number, number][];
  cost: number;
  steps: number;
}

/** `day10-2-arnau.ts`, with the real `MinPriorityQueue`; `log` gets, per region, each dequeued candidate and what its four `dir` did. */
function arnauPart2(text: string, log: { key: string; cost: number; steps: number; outcomes: number[] }[][]): number {
  const file = String(text).trim();
  const wall = "#";
  const stateKey = (positions: ArnauState["positions"]) => JSON.stringify(positions);
  const addState = (state: ArnauState, visited: Map<string, number>, queue: MinPriorityQueue<ArnauState>): boolean => {
    const key = stateKey(state.positions);
    if (visited.has(key) && visited.get(key)! <= state.cost) return false;
    visited.set(key, state.cost);
    queue.enqueue(state);
    return true;
  };
  const Maping = { "#": -1, "@": -2, S: 0, ".": -3 } as const;
  const splitColumns = (mazes: string): number[][][] => {
    const mazeLines = mazes.split("\n");
    const separations = [0];
    for (let i = 1; i < mazeLines[1]!.length - 1; i++) {
      if (mazeLines[1]![i] === wall) {
        if (!mazeLines.find((line) => line[i] !== "#")) separations.push(i);
      }
    }
    separations.push(mazeLines[1]!.length - 1);
    const separatedmazes: number[][][] = [];
    for (let i = 1; i < separations.length; i++) {
      separatedmazes[i - 1] = mazeLines.map((s) =>
        s
          .slice(separations[i - 1], separations[i]! + 1)
          .split("")
          .map((s) => Maping[s as keyof typeof Maping]),
      );
    }
    return separatedmazes;
  };
  const nextSteps = (pos: [number, number]): [number, number][] => [
    [pos[0] - 1, pos[1]],
    [pos[0], pos[1] + 1],
    [pos[0] + 1, pos[1]],
    [pos[0], pos[1] - 1],
  ];
  const evaluateMaze = (maze: number[][]) => {
    const candidates: [number, number][] = [[maze.length - 2, maze[0]!.length - 2]];
    let step = 0;
    while (candidates.length != 0) {
      step++;
      [...candidates].forEach((candidate) => {
        candidates.shift();
        nextSteps(candidate).forEach((neighbour) => {
          const neighbourValue = maze[neighbour[0]]![neighbour[1]]!;
          if (neighbourValue !== -1 && (neighbourValue > step || neighbourValue < -1)) {
            maze[neighbour[0]]![neighbour[1]] = step;
            candidates.push(neighbour);
          }
        });
      });
    }
  };
  const moveInMaze = (maze: number[][], pos: [number, number], dir: number): [number, number] => {
    const displacement = dir === 1 ? [-1, 0] : dir === 2 ? [0, 1] : dir === 3 ? [1, 0] : [0, -1];
    const nextStep: [number, number] = [pos[0] + displacement[0]!, pos[1] + displacement[1]!];
    return maze[nextStep[0]]![nextStep[1]] === -1 ? pos : nextStep;
  };
  const formatCadidate = (positions: [number, number][], mazes: number[][][], steps: number): ArnauState => {
    const evaluation = Math.max(...positions.map((pos, i) => mazes[i]![pos[0]]![pos[1]]!));
    return { positions, cost: evaluation + steps, steps };
  };
  const solveMultipleMazes = (mazes: number[][][]): number => {
    const entries: { key: string; cost: number; steps: number; outcomes: number[] }[] = [];
    log.push(entries);
    const candidates = new MinPriorityQueue<ArnauState>((state: ArnauState) => state.cost);
    const visited = new Map<string, number>();
    addState(formatCadidate(mazes.map(() => [1, 1]), mazes, 0), visited, candidates);
    while (!candidates.isEmpty()) {
      const candidate = candidates.dequeue()!;
      const entry = { key: stateKey(candidate.positions), cost: candidate.cost, steps: candidate.steps, outcomes: [NOT_TRIED, NOT_TRIED, NOT_TRIED, NOT_TRIED] };
      entries.push(entry);
      for (let dir = 0; dir < 4; dir++) {
        const nextCandidate = formatCadidate(
          candidate.positions.map((pos, i) => moveInMaze(mazes[i]!, pos, dir)),
          mazes,
          candidate.steps + 1,
        );
        if (nextCandidate.steps === nextCandidate.cost) {
          entry.outcomes[dir] = GOAL;
          return nextCandidate.steps;
        }
        entry.outcomes[dir] = addState(nextCandidate, visited, candidates) ? PUSHED : REJECTED;
      }
    }
    return 0;
  };
  const input = file.split("\n\n");
  const maps = input.map((mazes) => splitColumns(mazes));
  maps.forEach((mazes) => mazes.forEach((maze) => evaluateMaze(maze)));
  return maps.reduce((mult, mazes) => solveMultipleMazes(mazes) * mult, 1);
}

/** `day10-2-reference.ts`, minus the pair tables' size check (always small here); `log` gets each region's pops. */
function referencePart2(input: string, log: { states: string; steps: number }[][]): string {
  const UP = 0,
    DOWN = 1,
    LEFT = 2;
  const DIRECTIONS = [0, 1, 2, 3];
  interface Region {
    grid: string[];
    width: number;
  }
  interface Machine {
    size: number;
    next: Int32Array;
    sheltered: boolean[];
  }
  const step = ({ grid, width }: Region, cell: number, direction: number): number => {
    const row = Math.floor(cell / width);
    const column = cell % width;
    const [nextRow, nextColumn] = direction === UP ? [row - 1, column] : direction === DOWN ? [row + 1, column] : direction === LEFT ? [row, column - 1] : [row, column + 1];
    const tile = grid[nextRow!]?.[nextColumn!];
    return tile === undefined || tile === "#" ? cell : nextRow! * width + nextColumn!;
  };
  const tileAt = ({ grid, width }: Region, cell: number) => grid[Math.floor(cell / width)]![cell % width];
  const areasWithRobots = (region: Region): number[][] => {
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
  };
  const broadcast = (region: Region, robots: number[], direction: number): number[] => {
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
  };
  const buildMachine = (region: Region, startRobots: number[]): Machine => {
    const layouts = [startRobots];
    const indexOf = new Map([[startRobots.join(","), 0]]);
    const next: number[] = [];
    for (let state = 0; state < layouts.length; state++) {
      for (const direction of DIRECTIONS) {
        const moved = broadcast(region, layouts[state]!, direction);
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
    return { size: layouts.length, next: Int32Array.from(next), sheltered: layouts.map((robots) => robots.every((cell) => tileAt(region, cell) === "S")) };
  };
  // The bounds by plain forward BFS over the product, which gives the same distances as the backward one.
  const bfsTo = (sizes: number[], nexts: Int32Array[], sheltered: (s: number[]) => boolean): Map<string, number> => {
    const all: number[][] = [];
    const rec = (prefix: number[]) => {
      if (prefix.length === sizes.length) return void all.push(prefix);
      for (let s = 0; s < sizes[prefix.length]!; s++) rec([...prefix, s]);
    };
    rec([]);
    const dist = new Map<string, number>();
    const preds = new Map<string, string[]>();
    for (const s of all) {
      for (let d = 0; d < 4; d++) {
        const to = s.map((x, i) => nexts[i]![x * 4 + d]!).join(",");
        preds.set(to, [...(preds.get(to) ?? []), s.join(",")]);
      }
    }
    const queue = all.filter(sheltered).map((s) => s.join(","));
    for (const k of queue) dist.set(k, 0);
    for (const k of queue) {
      for (const p of preds.get(k) ?? []) {
        if (dist.has(p)) continue;
        dist.set(p, dist.get(k)! + 1);
        queue.push(p);
      }
    }
    return dist;
  };
  const fewestBroadcasts = (grid: string[]): number => {
    const region = { grid, width: grid[0]!.length };
    const machines = areasWithRobots(region).map((robots) => buildMachine(region, robots));
    const singles = machines.map((m) => bfsTo([m.size], [m.next], (s) => m.sheltered[s[0]!]!));
    const pairs: { i: number; j: number; table: Map<string, number> }[] = [];
    machines.forEach((a, i) => machines.slice(i + 1).forEach((b, o) => pairs.push({ i, j: i + 1 + o, table: bfsTo([a.size, b.size], [a.next, b.next], (s) => a.sheltered[s[0]!]! && b.sheltered[s[1]!]!) })));
    const lowerBound = (states: number[]) => {
      let bound = 0;
      for (let i = 0; i < singles.length; i++) {
        const d = singles[i]!.get(String(states[i]));
        if (d === undefined) return Infinity;
        bound = Math.max(bound, d);
      }
      for (const { i, j, table } of pairs) {
        const d = table.get(`${states[i]},${states[j]}`);
        if (d === undefined) return Infinity;
        bound = Math.max(bound, d);
      }
      return bound;
    };
    const pops: { states: string; steps: number }[] = [];
    log.push(pops);
    const keyOf = (states: number[]) => states.join(",");
    const start = machines.map(() => 0);
    const bestSteps = new Map<string, number>([[keyOf(start), 0]]);
    const buckets: { states: number[]; steps: number }[][] = [];
    buckets[lowerBound(start)] = [{ states: start, steps: 0 }];
    for (let f = 0; f < buckets.length; f++) {
      const bucket = buckets[f];
      while (bucket?.length) {
        const { states, steps } = bucket.pop()!;
        pops.push({ states: keyOf(states), steps });
        if (bestSteps.get(keyOf(states))! < steps) continue;
        if (states.every((state, i) => machines[i]!.sheltered[state])) return steps;
        for (const direction of DIRECTIONS) {
          const nextStates = states.map((state, i) => machines[i]!.next[state * 4 + direction]!);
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
  };
  return input
    .split("\n\n")
    .map((block) => BigInt(fewestBroadcasts(block.split("\n"))))
    .reduce((product, count) => product * count, 1n)
    .toString();
}

// --- the generator's shape -----------------------------------------------------------------------------

describe("day 10 generator", () => {
  for (const seed of SEEDS) {
    test(`seed ${seed} is shaped like the real input`, () => {
      const text = generate(seed);
      expect(text.endsWith("\n")).toBe(false);
      const blocks = text.split("\n\n");
      expect(blocks.length).toBeGreaterThanOrEqual(SHAPE.regions.min);
      expect(blocks.length).toBeLessThanOrEqual(SHAPE.regions.max);
      for (const block of blocks) {
        const rows = block.split("\n");
        const k = (rows.length - 1) / 2;
        expect(Number.isInteger(k)).toBe(true);
        expect(k).toBeGreaterThanOrEqual(SHAPE.k.min);
        expect(k).toBeLessThanOrEqual(SHAPE.k.max);
        const count = (rows[0]!.length - 1) / (2 * k);
        expect(Number.isInteger(count)).toBe(true);
        expect(count).toBeGreaterThanOrEqual(SHAPE.mazes[k]!.min);
        expect(count).toBeLessThanOrEqual(SHAPE.mazes[k]!.max);
        for (const row of rows) expect(row).toMatch(/^[#.@S]+$/);
        for (const row of rows) expect(row.length).toBe(rows[0]!.length);
        // Outer walls, shared wall columns, cells on odd coordinates, posts on even ones.
        expect(rows[0]).toMatch(/^#+$/);
        expect(rows.at(-1)).toMatch(/^#+$/);
        for (let m = 0; m <= count; m++) for (const row of rows) expect(row[m * 2 * k]).toBe("#");
        for (let r = 0; r < rows.length; r += 2) for (let c = 0; c < rows[0]!.length; c += 2) expect(rows[r]![c]).toBe("#");
        for (let r = 1; r < rows.length; r += 2) for (let c = 1; c < rows[0]!.length; c += 2) expect(rows[r]![c]).not.toBe("#");
        for (let m = 0; m < count; m++) {
          const c0 = m * 2 * k;
          expect(rows[1]![c0 + 1]).toBe("@");
          expect(rows[2 * k - 1]![c0 + 2 * k - 1]).toBe("S");
          // A perfect maze: k² cells joined by k² - 1 passages.
          let passages = 0;
          for (let r = 1; r < rows.length - 1; r++) {
            for (let c = c0 + 1; c < c0 + 2 * k; c++) if ((r + c) % 2 === 1 && rows[r]![c] !== "#") passages++;
          }
          expect(passages).toBe(k * k - 1);
        }
        expect((block.match(/@/g) ?? []).length).toBe(count);
        expect((block.match(/S/g) ?? []).length).toBe(count);
      }
    });
  }

  test("the same seed gives the same input", () => {
    expect(generate("k3x9q")).toBe(generate("k3x9q"));
  });
});

// --- each model against its file ----------------------------------------------------------------------

const inputs: [string, string][] = [["sample", sample], ...SEEDS.map((s) => [`seed ${s}`, generate(s)] as [string, string])];

describe("day 10 part 1 models follow their files", () => {
  test("the sample's answers", () => {
    expect(arnau1(sample).printed).toBe("48384");
    expect(reference1(sample).printed).toBe("48384");
    expect(arnau1(sample).regions.map((r) => r.sum)).toEqual([28, 36, 48]);
  });

  for (const [name, text] of inputs) {
    test(`on ${name}`, () => {
      const log: string[][][] = [];
      const a = arnau1(text);
      expect(a.printed).toBe(String(arnauPart1(text, log)));
      const searches = a.regions.flatMap((r) => r.searches);
      expect(searches.map((s) => s.levels.map((lv) => s.checks.slice(lv.first, lv.first + lv.count).filter((c) => c.set).map((c) => `[${Math.floor(c.to / s.maze.w)},${c.to % s.maze.w}]`)))).toEqual(log);
      // Every candidate checks its four neighbours.
      for (const s of searches) expect(s.checks.length).toBe(4 * s.levels.reduce((n, lv) => n + lv.candidates.length, 0));

      const rlog: { order: number[]; bfs: number[][]; costs: number[][] }[] = [];
      const r = reference1(text);
      expect(r.printed).toBe(referencePart1(text, rlog));
      expect(r.regions.flatMap((g) => g.areas.map((x) => ({ order: x.area.order, bfs: x.bfs.map((b) => b.order), costs: x.hungarian.costs })))).toEqual(rlog);
      expect(r.printed).toBe(a.printed);
    });
  }
});

describe("day 10 part 2 models follow their files", () => {
  test("the sample's answers", () => {
    expect(arnau2(sample).printed).toBe("11424");
    expect(reference2(sample).printed).toBe("11424");
    expect(arnau2(sample).regions.map((r) => r.answer)).toEqual([21, 16, 34]);
  });

  for (const [name, text] of inputs) {
    test(`on ${name}`, () => {
      const log: { key: string; cost: number; steps: number; outcomes: number[] }[][] = [];
      const a = arnau2(text);
      expect(a.printed).toBe(String(arnauPart2(text, log)));
      expect(
        a.regions.map((reg) =>
          Array.from(reg.dequeued, (id, d) => ({
            key: JSON.stringify(reg.evaluations.map((e, i) => [Math.floor(reg.positions[id * reg.n + i]! / e.maze.w), reg.positions[id * reg.n + i]! % e.maze.w])),
            cost: reg.cost[id]!,
            steps: reg.steps[id]!,
            outcomes: Array.from(reg.outcome.slice(d * 4, d * 4 + 4)),
          })),
        ),
      ).toEqual(log);

      const rlog: { states: string; steps: number }[][] = [];
      const r = reference2(text);
      expect(r.printed).toBe(referencePart2(text, rlog));
      expect(r.regions.map((reg) => reg.pops.map((p) => ({ states: p.states.join(","), steps: p.steps })))).toEqual(rlog);
      expect(r.printed).toBe(a.printed);
      // The reference's bounds leave it far fewer states to look at.
      for (let i = 0; i < r.regions.length; i++) expect(r.regions[i]!.pops.length).toBeLessThanOrEqual(a.regions[i]!.dequeued.length + 1);
    });
  }

  test("the start's evaluation is the farthest robot's distance", () => {
    for (const reg of arnau2(sample).regions) {
      expect(reg.cost[0]).toBe(Math.max(...reg.evaluations.map((e) => e.values[1 * e.maze.w + 1]!)));
    }
  });
});

describe("day 10 variants", () => {
  test("no main file: the page's first solution is Arnau's", () => {
    expect(variantOf(undefined)).toBe("arnau");
    expect(solve(sample, 1, undefined).kind).toBe("arnau1");
    expect(solve(sample, 1, "reference").kind).toBe("reference1");
    expect(solve(sample, 2, "arnau").kind).toBe("arnau2");
    expect(solve(sample, 2, "reference").kind).toBe("reference2");
  });
});
