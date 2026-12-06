import { describe, expect, test } from "bun:test";
import { solve as reference1 } from "../../../../day-6/day6-1-reference";
import { solve as reference2 } from "../../../../day-6/day6-2-reference";
import { randomInput } from "../../domain/input";
import type { Seed } from "../../domain/random";
import generator, { SHAPE } from "./generator";
import { anchoredLayout, build, diamond, frame, layoutOf, parseWires, peel, straight, walk, type Point } from "./model";
import sample1 from "./sample.txt?raw";
import sample2 from "./sample-2.txt?raw";

const generate = (seed: Seed) => randomInput(generator, seed).text;
const SEEDS = ["a", "k3x9q", "zzzzz", "00000", "hello", "b7", "q1w2e"];
const REFERENCE_ANCHORS = SHAPE.anchors.map(([id, x, y]) => ({ id, at: { x, y } }));

// --- the solution files, minus the file reading, instrumented ------------------------------

/** `day6-1-aleix.ts`; `log` gets each pass's edgeLights in the order they are removed. */
function aleix1(text: string, log: number[][]): number | undefined {
  const input = text.split("\n").map((l) => l.split("-"));
  const lights = new Map<number, Set<number>>();
  const addOrCreateConnection = (map: Map<number, Set<number>>, key: number, valuesToAdd: number[]) => {
    if (!map.has(key)) map.set(key, new Set());
    for (const value of valuesToAdd) map.get(key)!.add(value);
  };
  for (const line of input) {
    const connections = line[1]!.split(",").map((p) => Number(p));
    const current = Number(line[0]);
    addOrCreateConnection(lights, current, connections);
    for (const connection of connections) addOrCreateConnection(lights, connection, [current]);
  }
  while (lights.size > 1) {
    const edgeLights = [...lights.entries()].filter(([_key, value]) => value.size < 4);
    log.push(edgeLights.map(([key]) => key));
    for (const [key] of edgeLights) {
      for (const link of lights.get(key)!) lights.get(link)?.delete(key);
      lights.delete(key);
    }
  }
  return [...lights.keys()][0];
}

/** `day6-1-arnau.ts`; `log` gets every corner `step` is called with, then the answer. */
function arnau1(text: string, log: number[]): number {
  const input = text.trim().split("\n");
  const connections = new Map<number, number[]>();
  input.forEach((instruction) => {
    const lightConnections = instruction.match(/\d+/g)?.map(Number) ?? [];
    const mainLight = lightConnections[0]!;
    for (let i = 1; i < lightConnections.length; i++) {
      const connectedLight = lightConnections[i]!;
      if (!connections.has(mainLight)) connections.set(mainLight, [connectedLight]);
      else connections.get(mainLight)!.push(connectedLight);
      if (!connections.has(connectedLight)) connections.set(connectedLight, [mainLight]);
      else connections.get(connectedLight)!.push(mainLight);
    }
  });
  const step = (corner: number, farSides: number[]): [number, number[]] => {
    log.push(corner);
    const nearSides = connections.get(corner)?.filter((a) => !farSides?.includes(a));
    if (nearSides?.length !== 2) return [-1, []];
    const connectionsSide1 = connections.get(nearSides[0]!);
    const connectionsSide2 = connections.get(nearSides[1]!);
    const nextCorner = connectionsSide1?.find((a) => a != corner && connectionsSide2?.includes(a)) ?? -1;
    return [nextCorner, nearSides];
  };
  const squareSide = Math.sqrt(connections.size);
  const steps = (squareSide - 1) / 2;
  const firstCorner = [...connections].find((a) => a[1].length === 2)?.[0] ?? -1;
  let nextCorner: [number, number[]] = [firstCorner, []];
  for (let i = 0; i < steps; i++) nextCorner = step(nextCorner[0], nextCorner[1]);
  return nextCorner[0];
}

/** `day6-2-aleix.ts`: its grid and the four positions it prints. */
function aleix2(text: string): { grid: number[][]; positions: [number, number][] } {
  const input = text.split("\n").map((l) => l.split("-"));
  const lights = new Map<number, Set<number>>();
  const addOrCreateConnection = (map: Map<number, Set<number>>, key: number, valuesToAdd: number[]) => {
    if (!map.has(key)) map.set(key, new Set());
    for (const value of valuesToAdd) map.get(key)!.add(value);
  };
  for (const line of input) {
    const connections = line[1]!.split(",").map((p) => Number(p));
    const current = Number(line[0]);
    addOrCreateConnection(lights, current, connections);
    for (const connection of connections) addOrCreateConnection(lights, connection, [current]);
  }
  const boxSide = Math.sqrt(lights.size);
  const grid: number[][] = Array.from({ length: boxSide }, () => new Array(boxSide).fill(0));
  const startingEdge = [...lights.entries()].filter((l) => l[1].size === 2)[0]!;
  const placed = new Set<number>();
  const place = (i: number, j: number, light: number) => {
    grid[i]![j] = light;
    placed.add(light);
  };
  let i = 0;
  let j = 0;
  place(i, j, startingEdge[0]);
  place(i, j + 1, startingEdge[1].values().next().value!);
  for (j = 2; j < boxSide; j++) {
    const next = [...lights.get(grid[i]![j - 1]!)!.values()].find((l) => !placed.has(l) && lights.get(l)!.size < 4)!;
    place(i, j, next);
  }
  for (i = 1; i < boxSide; i++) {
    for (j = 0; j < boxSide; j++) {
      const below = [...lights.get(grid[i - 1]![j]!)!.values()].find((l) => !placed.has(l))!;
      place(i, j, below);
    }
  }
  const findPosition = (findNumber: number): [number, number] => {
    for (let a = 0; a < grid.length; a++) for (let b = 0; b < grid[a]!.length; b++) if (grid[a]![b] === findNumber) return [a, b];
    throw new Error("Number not found!");
  };
  return { grid, positions: [findPosition(1), findPosition(2), findPosition(3), findPosition(2026)] };
}

/** `day6-2-arnau.ts`; `log` gets every fatherLight with its pair, in the order it is expanded. */
function arnau2(text: string, log: [number, number, number][]): [number, number] {
  const input = text.trim().split("\n");
  const connections = new Map<number, number[]>();
  const references = new Map<number, [number, number]>([
    [1, [47, 30]],
    [2, [29, 59]],
    [3, [56, 35]],
  ]);
  const foundReferences = new Set<number>();
  input.forEach((instruction) => {
    const lightConnections = instruction.match(/\d+/g)?.map(Number) ?? [];
    const mainLight = lightConnections[0]!;
    for (let i = 1; i < lightConnections.length; i++) {
      const connectedLight = lightConnections[i]!;
      if (!connections.has(mainLight)) connections.set(mainLight, [connectedLight]);
      else connections.get(mainLight)!.push(connectedLight);
      if (!connections.has(connectedLight)) connections.set(connectedLight, [mainLight]);
      else connections.get(connectedLight)!.push(mainLight);
    }
  });
  const auxiliarCenter = 2026;
  const computedLights = new Map<number, [number, number]>();
  const toComputeLights = new Map<number, [number, number]>();
  const cordenatecompresor = Math.sqrt(connections.size) + 100;
  const finalCandidates = new Set<number>();
  toComputeLights.set(auxiliarCenter, [0, 0]);
  while (finalCandidates.size !== 1) {
    const computingLights = [...toComputeLights];
    toComputeLights.clear();
    computingLights.forEach((fatherLight) => {
      const fatherLightPos = fatherLight[1];
      log.push([fatherLight[0], fatherLightPos[0], fatherLightPos[1]]);
      connections
        .get(fatherLight[0])!
        .filter((neighbourLight) => !computedLights.has(neighbourLight))
        .forEach((newLight) => {
          const computedLightPos = toComputeLights.get(newLight);
          if (!computedLightPos) toComputeLights.set(newLight, [fatherLightPos[0] + 1, fatherLightPos[1]]);
          else if (computedLightPos![0] - 2 === fatherLightPos[0]) toComputeLights.set(newLight, [computedLightPos[0] - 1, computedLightPos[1] + 1]);
          else if (computedLightPos![0] > fatherLightPos[0]) toComputeLights.set(newLight, [computedLightPos[0] - 1, fatherLightPos[1] + 1]);
        });
      computedLights.set(fatherLight[0], fatherLight[1]);
      if (references.has(fatherLight[0])) {
        foundReferences.add(fatherLight[0]);
        const reference = references.get(fatherLight[0])!;
        const displacement = computedLights.get(fatherLight[0])!;
        let auxCandidates = [
          [reference[0] + displacement[0], reference[1] + displacement[1]],
          [reference[0] - displacement[0], reference[1] + displacement[1]],
          [reference[0] + displacement[0], reference[1] - displacement[1]],
          [reference[0] - displacement[0], reference[1] - displacement[1]],
          [reference[0] + displacement[1], reference[1] + displacement[0]],
          [reference[0] - displacement[1], reference[1] + displacement[0]],
          [reference[0] + displacement[1], reference[1] - displacement[0]],
          [reference[0] - displacement[1], reference[1] - displacement[0]],
        ] as [number, number][];
        if (foundReferences.size === 1) {
          auxCandidates.forEach((a) => finalCandidates.add(a[0] * cordenatecompresor + a[1]));
        } else {
          auxCandidates = auxCandidates.filter((a) => finalCandidates.has(a[0] * cordenatecompresor + a[1]));
          finalCandidates.clear();
          auxCandidates.forEach((a) => finalCandidates.add(a[0] * cordenatecompresor + a[1]));
        }
      }
    });
  }
  const x = Math.trunc([...finalCandidates][0]! / cordenatecompresor);
  const y = [...finalCandidates][0]! - x * cordenatecompresor;
  return [x, y];
}

// --- the generator's shape -------------------------------------------------------------------

describe("day 6 generator", () => {
  for (const seed of SEEDS) {
    test(`seed ${seed} is shaped like the real input`, () => {
      const text = generate(seed);
      expect(text.endsWith("\n")).toBe(false);
      const lines = text.split("\n");
      const heads = lines.map((l) => Number(l.split("-")[0]));
      expect(new Set(heads).size).toBe(heads.length); // a light starts at most one line
      const ids = new Set<number>();
      const wires = new Set<string>();
      for (const line of lines) {
        expect(line).toMatch(/^\d+-\d+(,\d+){0,3}$/);
        const [head, rest] = line.split("-") as [string, string];
        ids.add(Number(head));
        for (const to of rest.split(",").map(Number)) {
          ids.add(to);
          const key = [Math.min(Number(head), to), Math.max(Number(head), to)].join();
          expect(wires.has(key)).toBe(false); // each wire written once
          wires.add(key);
        }
      }
      const side = Math.sqrt(ids.size);
      expect(Number.isInteger(side) && side % 2 === 1).toBe(true);
      expect(side).toBeGreaterThanOrEqual(SHAPE.side.min);
      expect(side).toBeLessThanOrEqual(SHAPE.side.max);
      expect(wires.size).toBe(2 * side * (side - 1));
      for (const id of ids) expect(id >= 1 && id <= SHAPE.maxId).toBe(true);
      for (const id of [1, 2, 3, 2026]) expect(ids.has(id)).toBe(true);
      // Some orientation puts 1, 2 and 3 on part 2's anchors.
      expect(anchoredLayout(layoutOf(parseWires(text).adj))).toBeDefined();
    });
  }
});

// --- each model against its file -------------------------------------------------------------

const inputs: [string, string][] = [["sample", sample1], ["sample-2", sample2], ...SEEDS.map((s) => [`seed ${s}`, generate(s)] as [string, string])];

describe("day 6 models follow their files", () => {
  for (const [name, text] of inputs) {
    test(`part 1 on ${name}`, () => {
      const wires = parseWires(text);
      const log: number[][] = [];
      const expected = aleix1(text, log);
      const p = peel(wires);
      expect(p.answer).toBe(expected);
      expect(p.rounds.map((r) => r.edge)).toEqual(log);

      const corners: number[] = [];
      const answer = arnau1(text, corners);
      const w = walk(wires);
      expect(w.answer).toBe(answer);
      expect(w.walk.map((s) => s.corner)).toEqual(corners);

      const s = straight(wires);
      expect(s.answer).toBe(reference1(text));
      expect(s.answer).toBe(expected);
      // The L walks half the side twice.
      expect(s.border.path.length - 1 + s.inner.path.length - 1).toBe(2 * s.half);
    });

    if (name === "sample") continue;
    test(`part 2 on ${name}`, () => {
      const wires = parseWires(text);
      const { grid, positions } = aleix2(text);
      const b = build(wires);
      for (const p of b.placements) expect(grid[p.i]![p.j]).toBe(p.light);
      expect(b.placements.length).toBe(grid.length * grid.length);
      expect(b.finds.map((f) => f.pos)).toEqual(positions);

      const log: [number, number, number][] = [];
      const answer = arnau2(text, log);
      const d = diamond(wires);
      expect(d.answer).toEqual(answer);
      expect(d.visits.map((v) => [v.light, v.pos[0], v.pos[1]])).toEqual(log);

      const f = frame(wires);
      const r = reference2(text, REFERENCE_ANCHORS, SHAPE.target);
      expect(f.answer).toEqual([r.x, r.y] as Point);
      expect(f.answer).toEqual(answer);
    });
  }

  test("the hand maths reproduces the notebook on the part 2 sample", () => {
    const b = build(parseWires(sample2));
    // The sample is laid out like his real input: his grid isn't turned, so k is 1 on both axes.
    expect(b.hand!.k[0][0]).toBe(b.hand!.k[0][1]);
    expect(b.hand!.k[1][0]).toBe(b.hand!.k[1][1]);
    expect(b.hand!.D2).toEqual(diamond(parseWires(sample2)).answer!);
  });
});
