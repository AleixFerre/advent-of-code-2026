import { describe, expect, test } from "bun:test";
import { randomInput } from "../../domain/input";
import type { Seed } from "../../domain/random";
import generator, { SHAPE } from "./generator";
import { aleix, arnau, parseDoc, printed, reference, type Point } from "./model";
import sample from "./sample.txt?raw";
import sampleEdge from "./sample-edge.txt?raw";

const generate = (seed: Seed) => randomInput(generator, seed).text;
const SEEDS = ["a", "k3x9q", "zzzzz", "00000", "hello", "b7", "q1w2e"];

// --- the solution files, minus the file reading, instrumented ------------------------------

/** `day7-1-aleix.ts`; `log` gets the name of every action run, in order. */
function aleixFile(text: string, log: string[]): Point | null {
  type P = [number, number];
  type Action = () => P | null;
  type Locations = Map<string, Action[]>;
  const lines = text.split("\n").map((l) => l.split(" is "));
  const locations: Locations = new Map<string, Action[]>();
  const resolveRecipe = (actions: Action[]): P | null => {
    for (const action of actions) {
      const res = action();
      if (res) return res;
    }
    return null;
  };
  const parseAction = (action: string, locations: Locations): Action => {
    if (action.startsWith("at")) {
      return () =>
        action
          .split(" ")[1]!
          .split(",")
          .map((p) => Number(p)) as P;
    }
    if (action.startsWith("between")) {
      return () => {
        const [pointId1, pointId2] = action.replace("between ", "").split(" and ") as [string, string];
        const pointRecipe1 = locations.get(pointId1);
        const pointRecipe2 = locations.get(pointId2);
        if (!pointRecipe1 || !pointRecipe2) return null;
        const point1 = resolveRecipe(pointRecipe1);
        const point2 = resolveRecipe(pointRecipe2);
        if (!point1 || !point2) return null;
        return [point2[0] + (point1[0] - point2[0]) / 2, point2[1] + (point1[1] - point2[1]) / 2];
      };
    }
    return () => {
      const [vectorUnparsed, to] = action.split(" from ") as [string, string];
      const distance: P = vectorUnparsed.split(",").map((s) => Number(s)) as P;
      const pointToRecipe = locations.get(to);
      if (!pointToRecipe) return null;
      const pointTo = resolveRecipe(pointToRecipe);
      if (!pointTo) return null;
      return [pointTo[0] + distance[0], pointTo[1] + distance[1]] as P;
    };
  };
  for (const [key, unparsedAction] of lines) {
    const current = locations.get(key!);
    // Instrumented: the action logs its name before it runs.
    const parsed = parseAction(unparsedAction!, locations);
    const logged: Action = () => {
      log.push(key!);
      return parsed();
    };
    if (current) locations.set(key!, [...current, logged]);
    else locations.set(key!, [logged]);
  }
  return resolveRecipe(locations.get("SHOVEL")!);
}

/** `day7-1-arnau.ts`; `log` gets the name of every `getPosition` call; `printed` what it prints. */
function arnauFile(text: string, log: string[], printed: string[]): Point {
  type PosFn = () => Position;
  class Position {
    constructor(
      public x: number,
      public y: number,
    ) {}
    add(other: Position): Position {
      return new Position(this.x + other.x, this.y + other.y);
    }
    divide(scalar: number): Position {
      return new Position(this.x / scalar, this.y / scalar);
    }
    toString(): string {
      return `${this.x},${this.y}`;
    }
    static fromString = (s: string) => {
      const aux = s.split(",");
      return new Position(Number(aux[0]), Number(aux[1]));
    };
  }
  const posAt =
    (pos: Position): PosFn =>
    () =>
      pos;
  const posFrom =
    (pos: PosFn, dis: Position): PosFn =>
    () =>
      pos().add(dis);
  const posBetween =
    (posA: PosFn, posB: PosFn): PosFn =>
    () =>
      posA().add(posB()).divide(2);
  class Instruction {
    name = "";
    constructor(
      public posF: PosFn[],
      public found: boolean = false,
    ) {}
    getPosition = (): Position => {
      log.push(this.name);
      if (this.found) return this.posF[0]!();
      if (this.posF.length <= 0) {
        printed.push("MECORRO!");
        return new Position(0, 0);
      }
      const auxF = this.posF.shift();
      this.posF.push(auxF!);
      const aux = auxF!();
      this.posF = [posAt(aux)];
      this.found = true;
      return aux;
    };
  }
  const file = String(text).trim();
  const input = file.split("\n");
  const positions = new Map<string, Instruction>();
  const named = (name: string, ins: Instruction) => ((ins.name = name), ins);
  const addPosition = (name: string, posF: PosFn, found: boolean = false): Instruction => {
    const aux = positions.get(name);
    if (!aux) positions.set(name, named(name, new Instruction([posF], found)));
    else if (found) {
      aux.posF = [posF];
      aux.found = true;
    } else if (aux.found) return positions.get(name)!;
    else aux.posF.push(posF);
    return positions.get(name)!;
  };
  const fillIfEmpty = (name: string): Instruction => {
    const aux = positions.get(name);
    if (!aux) positions.set(name, named(name, new Instruction([])));
    return positions.get(name)!;
  };
  const readInstruction = (instruction: string) => {
    const aux = instruction.split(" ") as string[];
    switch (true) {
      case /at/.test(instruction):
        addPosition(aux[0]!, posAt(Position.fromString(aux[3]!)), true);
        break;
      case /from/.test(instruction): {
        const pos = Position.fromString(aux[2]!);
        const insA = fillIfEmpty(aux[4]!);
        addPosition(aux[0]!, posFrom(insA.getPosition, pos));
        break;
      }
      case /between/.test(instruction): {
        const insC = fillIfEmpty(aux[3]!);
        const insD = fillIfEmpty(aux[5]!);
        addPosition(aux[0]!, posBetween(insD.getPosition, insC.getPosition));
        break;
      }
      default:
        break;
    }
  };
  input.forEach((instruction) => readInstruction(instruction));
  const p = positions.get("SHOVEL")!.getPosition();
  printed.push(p.toString());
  return [p.x, p.y];
}

/** `day7-1-reference.ts` (names as strings, not packed); `log` gets every rule applied, as its target and line. */
function referenceFile(text: string, log: string[]): Point {
  type Rule = { target: string; kind: "offset"; from: string; dx: number; dy: number; line: number } | { target: string; kind: "between"; first: string; second: string; line: number };
  const known = new Map<string, { x: number; y: number }>();
  const waitingOn = new Map<string, Rule[]>();
  const newlyKnown: string[] = [];
  const learn = (name: string, point: { x: number; y: number }) => {
    if (known.has(name)) return;
    known.set(name, point);
    newlyKnown.push(name);
  };
  const wait = (rule: Rule, on: string) => {
    if (!waitingOn.has(on)) waitingOn.set(on, []);
    waitingOn.get(on)!.push(rule);
  };
  const point = (s: string) => {
    const [x, y] = s.split(",").map(Number) as [number, number];
    return { x, y };
  };
  text.split("\n").forEach((l, line) => {
    const [target, rest] = l.split(" is ") as [string, string];
    if (rest.startsWith("at ")) learn(target, point(rest.slice(3)));
    else if (rest.startsWith("between ")) {
      const [first, second] = rest.slice(8).split(" and ") as [string, string];
      const rule: Rule = { target, kind: "between", first, second, line };
      wait(rule, rule.first);
      wait(rule, rule.second);
    } else {
      const [v, from] = rest.split(" from ") as [string, string];
      const { x: dx, y: dy } = point(v);
      const rule: Rule = { target, kind: "offset", from, dx, dy, line };
      wait(rule, rule.from);
    }
  });
  const apply = (rule: Rule) => {
    if (rule.kind === "offset") {
      const base = known.get(rule.from);
      return base && { x: base.x + rule.dx, y: base.y + rule.dy };
    }
    const first = known.get(rule.first);
    const second = known.get(rule.second);
    return first && second && { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 };
  };
  for (let i = 0; i < newlyKnown.length && !known.has("SHOVEL"); i++) {
    for (const rule of waitingOn.get(newlyKnown[i]!) ?? []) {
      log.push(`${rule.target}@${rule.line}`);
      const p = apply(rule);
      if (p) learn(rule.target, p);
    }
  }
  const p = known.get("SHOVEL");
  if (!p) throw new Error("SHOVEL cannot be located");
  return [p.x, p.y];
}

// --- the generator's shape -------------------------------------------------------------------

describe("day 7 generator", () => {
  for (const seed of SEEDS) {
    test(`seed ${seed} is shaped like the real input`, () => {
      const text = generate(seed);
      expect(text.endsWith("\n")).toBe(false);
      const lines = text.split("\n");
      for (const line of lines) expect(line).toMatch(/^[A-Z]{1,6} is (at \d+,\d+|[+-]\d+,[+-]\d+ from [A-Z]{1,6}|between [A-Z]{1,6} and [A-Z]{1,6})$/);
      expect(lines.length).toBeGreaterThan(740);
      expect(lines.length).toBeLessThan(830);
      const doc = parseDoc(text);
      expect(doc.byName.size).toBeGreaterThan(560);
      expect(doc.byName.size).toBeLessThan(620);
      const kinds = (k: string) => doc.defs.filter((d) => d.kind === k).length;
      expect(kinds("at")).toBe(SHAPE.at);
      expect(kinds("between")).toBeGreaterThan(275);
      expect(kinds("between")).toBeLessThan(375);
      expect(kinds("offset")).toBeGreaterThan(310);
      expect(kinds("offset")).toBeLessThan(410);

      // At most one workable definition per name, about 220 workable names, all on integers.
      const workable = (d: (typeof doc.defs)[number]) => d.refs.every((r) => doc.truth.has(r));
      for (const defs of doc.byName.values()) expect(defs.filter(workable).length).toBeLessThanOrEqual(1);
      expect(doc.truth.size).toBeGreaterThan(200);
      expect(doc.truth.size).toBeLessThan(245);
      for (const [x, y] of doc.truth.values()) expect(Number.isInteger(x) && Number.isInteger(y)).toBe(true);
      for (const d of doc.defs) {
        if (d.kind === "at") {
          expect(d.at![0] >= SHAPE.box.x0 - 1 && d.at![0] <= SHAPE.box.x1 + 1 && d.at![1] >= SHAPE.box.y0 - 1 && d.at![1] <= SHAPE.box.y1 + 1).toBe(true);
        }
        if (d.kind === "offset") expect(Math.max(Math.abs(d.by![0]), Math.abs(d.by![1]))).toBeLessThanOrEqual(SHAPE.maxOffset);
        if (d.kind === "between") expect(d.refs[0]).not.toBe(d.refs[1]);
      }
      const multi = [...doc.byName.values()].filter((defs) => defs.length > 1).length;
      expect(multi).toBeGreaterThan(160);
      expect(multi).toBeLessThan(225);
      const undefinedRefs = new Set(doc.defs.flatMap((d) => d.refs).filter((r) => !doc.byName.has(r)));
      expect(undefinedRefs.size).toBeGreaterThanOrEqual(SHAPE.undefined.min);
      expect(undefinedRefs.size).toBeLessThanOrEqual(SHAPE.undefined.max);

      // SHOVEL's tree: every name in it defined once and used once, 17 names deep.
      const tree = new Set<string>();
      const depth = (name: string): number => {
        expect(tree.has(name)).toBe(false);
        tree.add(name);
        const defs = doc.byName.get(name)!;
        expect(defs.length).toBe(1);
        return defs[0]!.kind === "at" ? 0 : 1 + Math.max(...defs[0]!.refs.map(depth));
      };
      expect(depth("SHOVEL")).toBe(SHAPE.depth);
      expect(tree.size).toBeGreaterThan(120);
      expect(tree.size).toBeLessThan(160);

      // One loop, among dead names.
      const color = new Map<string, number>();
      const loops: string[][] = [];
      const dfs = (name: string, path: string[]) => {
        color.set(name, 1);
        path.push(name);
        for (const d of doc.byName.get(name) ?? []) {
          for (const r of d.refs) {
            if (!doc.byName.has(r)) continue;
            if (color.get(r) === 1) loops.push(path.slice(path.indexOf(r)));
            else if (!color.has(r)) dfs(r, path);
          }
        }
        path.pop();
        color.set(name, 2);
      };
      for (const name of doc.byName.keys()) if (!color.has(name)) dfs(name, []);
      expect(loops.length).toBe(1);
      for (const name of loops[0]!) {
        expect(doc.truth.has(name)).toBe(false);
        expect(tree.has(name)).toBe(false);
      }
    });
  }
});

// --- each model against its file -------------------------------------------------------------

const inputs: [string, string][] = [["sample", sample], ["sample-edge", sampleEdge], ...SEEDS.map((s) => [`seed ${s}`, generate(s)] as [string, string])];

describe("day 7 models follow their files", () => {
  for (const [name, text] of inputs) {
    test(`on ${name}`, () => {
      const doc = parseDoc(text);

      const aleixLog: string[] = [];
      const a = aleix(doc);
      expect(a.error).toBeUndefined();
      expect(a.answer).toEqual(aleixFile(text, aleixLog));
      expect(a.steps.filter((s) => s.op === "try").map((s) => s.name)).toEqual(aleixLog);

      const arnauLog: string[] = [];
      const arnauPrinted: string[] = [];
      const r = arnau(doc);
      expect(r.error).toBeUndefined();
      expect(r.answer).toEqual(arnauFile(text, arnauLog, arnauPrinted));
      expect(r.steps.filter((s) => s.op === "get").map((s) => s.name)).toEqual(arnauLog);
      expect(r.mecorros).toBe(arnauPrinted.filter((p) => p === "MECORRO!").length);
      expect(printed(r)).toBe(arnauPrinted.at(-1)!);

      const refLog: string[] = [];
      const f = reference(doc);
      expect(f.answer).toEqual(referenceFile(text, refLog));
      expect(f.steps.filter((s) => s.op === "apply").map((s) => `${s.name}@${s.def!.line}`)).toEqual(refLog);

      if (name === "sample-edge") {
        // The edge: Aleix backtracks and resolves D three times; Arnau caches MECORRO's (0,0).
        expect(a.answer).toEqual(f.answer);
        expect(a.steps.filter((s) => s.op === "call" && s.name === "D").length).toBe(3);
        expect(r.mecorros).toBe(1);
        expect(r.answer).not.toEqual(f.answer);
        expect(r.steps.some((s) => s.op === "cached" && s.name === "D")).toBe(true);
      } else {
        expect(a.answer).toEqual(f.answer);
        expect(r.answer).toEqual(f.answer);
      }
      if (name === "sample") expect(f.answer).toEqual([10185, 13797]);
    });
  }
});
