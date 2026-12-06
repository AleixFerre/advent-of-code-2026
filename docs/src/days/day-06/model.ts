/**
 * Day 6, solved step by step the way each solution file does it, so the
 * visualization can replay any instant. Pure: no DOM.
 *
 * The input is a square grid of lights given only as wires (`id-a,b,c`). Every
 * file starts the same way: it reads the lines into a map from each light to
 * its neighbours, both ways, in input order. Then each goes its own way:
 *
 * - `day6-1-aleix.ts` (`peel`): while more than one light is left, takes every
 *   light with fewer than 4 neighbours (the outer ring) and removes it,
 *   unhooking it from its neighbours. The last light standing is the middle.
 * - `day6-1-arnau.ts` (`walk`): finds the first corner in map order (2
 *   neighbours) and steps diagonally inwards `(squareSide-1)/2` times: the
 *   next corner is the light both "near sides" (the neighbours that aren't the
 *   previous step's near sides) share, other than the corner itself.
 * - `day6-2-aleix.ts` (`build`): lays the grid out from the first corner in map
 *   order, its first neighbour to the right, the first row along the border
 *   (unplaced neighbours with fewer than 4 wires) and every other row under the
 *   one above. Then scans it for lights 1, 2, 3 and 2026 and prints their
 *   positions; the rest he did by hand, so `hand` applies his notebook's
 *   formula to those positions: k = (B'−A')/(B−A) and D' = A' − (A−D)·k.
 * - `day6-2-arnau.ts` (`diamond`): a breadth-first search from light 2026 that
 *   gives each light a pair [far, near] (its offsets on the two axes, larger
 *   first) through his "clever formula", and, on reaching each of lights 1, 2
 *   and 3, the 8 places 2026 could be (its anchor ± the pair, both ways round).
 *   Only the places every reference agrees on stay; when one is left, it is
 *   the answer.
 * - `day6-1-reference.ts` (`straight`): from the first corner, walks `half`
 *   lights straight along the border, turns to the neighbour with 4 wires and
 *   walks `half` more. "Straight" is the neighbour that doesn't close a square
 *   with the light behind.
 * - `day6-2-reference.ts` (`frame`): numbers the border once around from the
 *   corner, goes straight from 1, 2, 3 (and later 2026) until the border to
 *   place each in its own frame, then tries the 8 symmetries in order until
 *   the offsets 1→2 and 1→3 fit, and maps 2026 with it.
 */
import type { Part } from "../../domain/day";
import { SHAPE } from "./generator";

export type Point = readonly [number, number];

// --- the wires ---------------------------------------------------------------

export interface Line {
  head: number;
  to: number[];
}

export interface Wires {
  lines: Line[];
  /**
   * Each light's neighbours, in the order every file builds them: keys by first
   * appearance (a line's head, then its IDs), neighbours by the order the wires
   * were read.
   */
  adj: Map<number, number[]>;
}

export function parseWires(text: string): Wires {
  const lines: Line[] = [];
  const adj = new Map<number, number[]>();
  const add = (key: number, value: number) => {
    const list = adj.get(key);
    if (list) list.push(value);
    else adj.set(key, [value]);
  };
  for (const raw of text.split("\n")) {
    const nums = raw.match(/\d+/g)?.map(Number) ?? [];
    if (nums.length < 2) continue;
    const [head, ...to] = nums as [number, ...number[]];
    lines.push({ head, to });
    for (const t of to) {
      add(head, t);
      add(t, head);
    }
  }
  return { lines, adj };
}

// --- where to draw each light ---------------------------------------------------

export interface Layout {
  side: number;
  /** Column, row of each light, from 0. */
  pos: Map<number, Point>;
}

/** The grid untangled from its first corner (any orientation), only to draw it. */
export function layoutOf(adj: Map<number, number[]>): Layout {
  const side = Math.round(Math.sqrt(adj.size));
  const pos = new Map<number, Point>();
  const corner = [...adj].find(([, n]) => n.length === 2)?.[0];
  if (corner === undefined || side * side !== adj.size) return { side, pos };
  const grid: number[][] = [];
  const placed = new Set<number>();
  const put = (r: number, c: number, id: number) => {
    (grid[r] ??= [])[c] = id;
    placed.add(id);
    pos.set(id, [c, r]);
  };
  put(0, 0, corner);
  if (side === 1) return { side, pos };
  put(0, 1, adj.get(corner)![0]!);
  for (let c = 2; c < side; c++) {
    const next = adj.get(grid[0]![c - 1]!)!.find((l) => !placed.has(l) && adj.get(l)!.length < 4);
    if (next === undefined) return { side, pos };
    put(0, c, next);
  }
  for (let r = 1; r < side; r++) {
    for (let c = 0; c < side; c++) {
      const below = adj.get(grid[r - 1]![c]!)!.find((l) => !placed.has(l));
      if (below === undefined) return { side, pos };
      put(r, c, below);
    }
  }
  return { side, pos };
}

const TRANSFORMS: ((p: Point) => Point)[] = [
  ([x, y]) => [x, y],
  ([x, y]) => [-x, y],
  ([x, y]) => [x, -y],
  ([x, y]) => [-x, -y],
  ([x, y]) => [y, x],
  ([x, y]) => [-y, x],
  ([x, y]) => [y, -x],
  ([x, y]) => [-y, -x],
];

/**
 * The grid on part 2's coordinates: the rotation or flip and the shift that put
 * lights 1, 2 and 3 on their anchors. Undefined when no orientation fits.
 */
export function anchoredLayout(layout: Layout): Map<number, Point> | undefined {
  const at = (id: number) => layout.pos.get(id);
  const [a, b, c] = SHAPE.anchors;
  const pa = at(a[0]);
  const pb = at(b[0]);
  const pc = at(c[0]);
  if (!pa || !pb || !pc) return undefined;
  for (const f of TRANSFORMS) {
    const ta = f(pa);
    const dx = a[1] - ta[0];
    const dy = a[2] - ta[1];
    const ok = [
      [pb, b],
      [pc, c],
    ].every(([p, anchor]) => {
      const t = f(p as Point);
      return t[0] + dx === (anchor as readonly number[])[1] && t[1] + dy === (anchor as readonly number[])[2];
    });
    if (!ok) continue;
    const out = new Map<number, Point>();
    for (const [id, p] of layout.pos) {
      const t = f(p);
      out.set(id, [t[0] + dx, t[1] + dy]);
    }
    return out;
  }
  return undefined;
}

// --- day6-1-aleix.ts: peel the rings ------------------------------------------

export interface PeelRound {
  /** Every entry the filter checks, in map order, with its `value.size`. */
  checks: { light: number; size: number }[];
  /** The ones with `value.size < 4`, removed in that order. */
  edge: number[];
}

export interface PeelModel {
  kind: "peel";
  rounds: PeelRound[];
  /** `lights.keys().toArray()[0]`. */
  answer: number | undefined;
}

export function peel(wires: Wires): PeelModel {
  const lights = new Map<number, Set<number>>();
  for (const [k, v] of wires.adj) lights.set(k, new Set(v));
  const rounds: PeelRound[] = [];
  while (lights.size > 1) {
    const checks = [...lights].map(([light, value]) => ({ light, size: value.size }));
    const edge = checks.filter((c) => c.size < 4).map((c) => c.light);
    rounds.push({ checks, edge });
    for (const key of edge) {
      for (const link of lights.get(key)!) lights.get(link)?.delete(key);
      lights.delete(key);
    }
    // An even side ends empty; a grid that never shrinks would loop forever.
    if (edge.length === 0) break;
  }
  return { kind: "peel", rounds, answer: [...lights.keys()][0] };
}

// --- day6-1-arnau.ts: walk the diagonal ------------------------------------------

export interface CornerStep {
  corner: number;
  farSides: number[];
  /** `connections.get(corner)?.filter(a=>!farSides?.includes(a))`. */
  nearSides: number[];
  /** `connectionsSide1`, and what `find` checked on it: `a!=corner`, then `connectionsSide2?.includes(a)`. */
  side1: number[];
  side2: number[];
  checks: { a: number; notCorner: boolean; inSide2?: boolean }[];
  /** The step's result (−1 when the near sides aren't 2 or nothing matched). */
  next: number;
}

export interface WalkModel {
  kind: "walk";
  squareSide: number;
  steps: number;
  /** The entries `[...connections].find(a=>a[1].length===2)` looks at, with their lengths. */
  cornerScan: { light: number; length: number }[];
  firstCorner: number;
  walk: CornerStep[];
  answer: number;
}

export function walk(wires: Wires): WalkModel {
  const connections = wires.adj;
  const squareSide = Math.sqrt(connections.size);
  const steps = (squareSide - 1) / 2;
  const cornerScan: WalkModel["cornerScan"] = [];
  let firstCorner = -1;
  for (const [light, list] of connections) {
    cornerScan.push({ light, length: list.length });
    if (list.length === 2) {
      firstCorner = light;
      break;
    }
  }
  const out: CornerStep[] = [];
  let next: [number, number[]] = [firstCorner, []];
  for (let i = 0; i < steps; i++) {
    const [corner, farSides] = next;
    const nearSides = connections.get(corner)?.filter((a) => !farSides.includes(a)) ?? [];
    if (nearSides.length !== 2) {
      out.push({ corner, farSides, nearSides, side1: [], side2: [], checks: [], next: -1 });
      next = [-1, []];
      continue;
    }
    const side1 = connections.get(nearSides[0]!) ?? [];
    const side2 = connections.get(nearSides[1]!) ?? [];
    const checks: CornerStep["checks"] = [];
    let found = -1;
    for (const a of side1) {
      const notCorner = a != corner;
      const inSide2 = notCorner ? side2.includes(a) : undefined;
      checks.push({ a, notCorner, inSide2 });
      if (notCorner && inSide2) {
        found = a;
        break;
      }
    }
    out.push({ corner, farSides, nearSides, side1, side2, checks, next: found });
    next = [found, nearSides];
  }
  return { kind: "walk", squareSide, steps, cornerScan, firstCorner, walk: out, answer: next[0] };
}

// --- day6-2-aleix.ts: build the grid, then by hand ---------------------------------

export interface Placement {
  i: number;
  j: number;
  light: number;
  /** The light whose neighbours were searched (left in row 0, above after), none for the first two. */
  from?: number;
  /** The neighbours `find` looked at, in order, and why each was skipped. */
  tried: { light: number; placed: boolean; size: number }[];
}

export interface Find {
  id: number;
  /** `[i, j]`, or undefined when `findPosition` throws. */
  pos?: Point;
  /** Cells the row-major scan read before stopping. */
  scanned: number;
}

export interface HandMaths {
  A: Point;
  B: Point;
  C: Point;
  D: Point;
  A2: Point;
  B2: Point;
  C2: Point;
  /** k = (B'−A') / (B−A), one ratio per axis, as numerator over denominator. */
  k: [[number, number], [number, number]];
  /** D' = A' − (A−D)·k. */
  D2: Point;
}

export interface BuildModel {
  kind: "build";
  boxSide: number;
  /** The entries with `size === 2`, in map order: `startingEdge` is the first. */
  corners: number[];
  placements: Placement[];
  finds: Find[];
  /** What the notebook computes from the printed positions; undefined when the code threw. */
  hand?: HandMaths;
}

export function build(wires: Wires): BuildModel {
  const lights = wires.adj;
  const boxSide = Math.sqrt(lights.size);
  const corners = [...lights].filter(([, v]) => v.length === 2).map(([k]) => k);
  const placements: Placement[] = [];
  const grid: number[][] = Array.from({ length: Math.max(0, Math.floor(boxSide)) }, () => new Array(Math.floor(boxSide)).fill(0));
  const placed = new Set<number>();
  const place = (p: Placement) => {
    grid[p.i]![p.j] = p.light;
    placed.add(p.light);
    placements.push(p);
  };
  const start = corners[0];
  const ok = start !== undefined && Number.isInteger(boxSide) && boxSide >= 2;
  if (ok) {
    place({ i: 0, j: 0, light: start, tried: [] });
    place({ i: 0, j: 1, light: lights.get(start)![0]!, tried: [] });
    const search = (from: number, test: (l: number) => boolean) => {
      const tried: Placement["tried"] = [];
      for (const l of lights.get(from)!) {
        tried.push({ light: l, placed: placed.has(l), size: lights.get(l)!.length });
        if (test(l)) return { tried, light: l };
      }
      return { tried, light: undefined };
    };
    outer: for (let j = 2; j < boxSide; j++) {
      const from = grid[0]![j - 1]!;
      const r = search(from, (l) => !placed.has(l) && lights.get(l)!.length < 4);
      if (r.light === undefined) break outer;
      place({ i: 0, j, light: r.light, from, tried: r.tried });
    }
    outer2: for (let i = 1; i < boxSide; i++) {
      for (let j = 0; j < boxSide; j++) {
        const from = grid[i - 1]![j]!;
        const r = search(from, (l) => !placed.has(l));
        if (r.light === undefined) break outer2;
        place({ i, j, light: r.light, from, tried: r.tried });
      }
    }
  }
  const finds: Find[] = [];
  for (const id of [1, 2, 3, SHAPE.target]) {
    let scanned = 0;
    let pos: Point | undefined;
    search: for (let i = 0; i < grid.length; i++) {
      for (let j = 0; j < grid[i]!.length; j++) {
        scanned++;
        if (grid[i]![j] === id) {
          pos = [i, j];
          break search;
        }
      }
    }
    finds.push({ id, pos, scanned });
    if (!pos) break; // `throw new Error('Number not found!')`
  }
  const [fa, fb, fc, fd] = finds;
  let hand: HandMaths | undefined;
  if (fa?.pos && fb?.pos && fc?.pos && fd?.pos) {
    const [, ...a2] = SHAPE.anchors[0];
    const [, ...b2] = SHAPE.anchors[1];
    const [, ...c2] = SHAPE.anchors[2];
    const A = fa.pos;
    const B = fb.pos;
    const D = fd.pos;
    const k: HandMaths["k"] = [
      [b2[0] - a2[0], B[0] - A[0]],
      [b2[1] - a2[1], B[1] - A[1]],
    ];
    const D2: Point = [a2[0] - (A[0] - D[0]) * (k[0][0] / k[0][1]), a2[1] - (A[1] - D[1]) * (k[1][0] / k[1][1])];
    hand = { A, B, C: fc.pos, D, A2: a2 as unknown as Point, B2: b2 as unknown as Point, C2: c2 as unknown as Point, k, D2 };
  }
  return { kind: "build", boxSide, corners, placements, finds, hand };
}

// --- day6-2-arnau.ts: the diamond search -------------------------------------------

export type Rule = "new" | "edge" | "vertex" | "kept";

export interface Update {
  newLight: number;
  /** `toComputeLights.get(newLight)` before, if it was there. */
  before?: Point;
  /** What it holds after (the same as before when no branch matched). */
  after: Point;
  /** `!computedLightPos`, `computedLightPos![0]-2 === fatherLightPos[0]`, `computedLightPos![0] > fatherLightPos[0]`, or none. */
  rule: Rule;
}

export interface ReferenceHit {
  id: number;
  reference: Point;
  displacement: Point;
  /** The 8 rotations and flips, in the file's order. */
  candidates: Point[];
  /** Which of them were kept (all of them for the first reference). */
  kept: boolean[];
  /** `finalCandidates` after this reference, decoded. */
  after: Point[];
}

export interface Visit {
  light: number;
  pos: Point;
  layer: number;
  /** The neighbours not in `computedLights`, and what each one did to `toComputeLights`. */
  updates: Update[];
  hit?: ReferenceHit;
}

export interface DiamondModel {
  kind: "diamond";
  cordenatecompresor: number;
  visits: Visit[];
  /** Index of each layer's first visit, plus the end. */
  layerStarts: number[];
  /** The decoded answer, or undefined when the loop never ends (no light 2026, or no single candidate). */
  answer?: Point;
  /** Why the loop wouldn't stop, when it wouldn't. */
  stuck?: string;
}

export function diamond(wires: Wires): DiamondModel {
  const connections = wires.adj;
  const references = new Map<number, Point>(SHAPE.anchors.map(([id, x, y]) => [id, [x, y] as Point]));
  const foundReferences = new Set<number>();
  const auxiliarCenter = SHAPE.target;
  const computedLights = new Map<number, Point>();
  const toComputeLights = new Map<number, Point>();
  const cordenatecompresor = Math.sqrt(connections.size) + 100;
  const finalCandidates = new Set<number>();
  const decode = (v: number): Point => {
    const x = Math.trunc(v / cordenatecompresor);
    return [x, v - x * cordenatecompresor];
  };
  toComputeLights.set(auxiliarCenter, [0, 0]);
  const visits: Visit[] = [];
  const layerStarts: number[] = [];
  let layer = 0;
  let stuck: string | undefined;
  while (finalCandidates.size !== 1) {
    const computingLights = [...toComputeLights];
    toComputeLights.clear();
    if (computingLights.length === 0) {
      stuck = "nothing left to search, and finalCandidates never gets down to 1";
      break;
    }
    layerStarts.push(visits.length);
    for (const [light, fatherLightPos] of computingLights) {
      const neighbours = connections.get(light);
      if (!neighbours) {
        stuck = `connections.get(${light}) is undefined`;
        break;
      }
      const updates: Update[] = [];
      for (const newLight of neighbours.filter((n) => !computedLights.has(n))) {
        const before = toComputeLights.get(newLight);
        let after: Point;
        let rule: Rule;
        if (!before) {
          after = [fatherLightPos[0] + 1, fatherLightPos[1]];
          rule = "new";
        } else if (before[0] - 2 === fatherLightPos[0]) {
          after = [before[0] - 1, before[1] + 1];
          rule = "edge";
        } else if (before[0] > fatherLightPos[0]) {
          after = [before[0] - 1, fatherLightPos[1] + 1];
          rule = "vertex";
        } else {
          after = before;
          rule = "kept";
        }
        toComputeLights.set(newLight, after);
        updates.push({ newLight, before, after, rule });
      }
      computedLights.set(light, fatherLightPos);
      let hit: ReferenceHit | undefined;
      const reference = references.get(light);
      if (reference) {
        foundReferences.add(light);
        const d = fatherLightPos;
        const candidates: Point[] = [
          [reference[0] + d[0], reference[1] + d[1]],
          [reference[0] - d[0], reference[1] + d[1]],
          [reference[0] + d[0], reference[1] - d[1]],
          [reference[0] - d[0], reference[1] - d[1]],
          [reference[0] + d[1], reference[1] + d[0]],
          [reference[0] - d[1], reference[1] + d[0]],
          [reference[0] + d[1], reference[1] - d[0]],
          [reference[0] - d[1], reference[1] - d[0]],
        ];
        const code = (a: Point) => a[0] * cordenatecompresor + a[1];
        let kept: boolean[];
        if (foundReferences.size === 1) {
          kept = candidates.map(() => true);
          candidates.forEach((a) => finalCandidates.add(code(a)));
        } else {
          kept = candidates.map((a) => finalCandidates.has(code(a)));
          finalCandidates.clear();
          candidates.forEach((a, i) => kept[i] && finalCandidates.add(code(a)));
        }
        hit = { id: light, reference, displacement: d, candidates, kept, after: [...finalCandidates].map(decode) };
      }
      visits.push({ light, pos: fatherLightPos, layer, updates, hit });
    }
    if (stuck) break;
    layer++;
  }
  layerStarts.push(visits.length);
  const answer = stuck ? undefined : decode([...finalCandidates][0]!);
  return { kind: "diamond", cordenatecompresor, visits, layerStarts, answer, stuck };
}

// --- the references: going straight ---------------------------------------------------

export interface StraightStep {
  prev: number;
  cur: number;
  /** `straightAhead`'s loop over cur's neighbours: each one but prev, and the light that closes a square with prev, if any. */
  tries: { light: number; closesWith?: number }[];
  next: number;
}

/** `straightAhead(prev, cur)`: the first neighbour of cur, other than prev, that shares no neighbour with prev besides cur. */
function straightAhead(adj: Map<number, number[]>, prev: number, cur: number): StraightStep {
  const tries: StraightStep["tries"] = [];
  for (const light of adj.get(cur)!) {
    if (light === prev) continue;
    const closesWith = adj.get(light)!.find((corner) => corner !== cur && adj.get(corner)!.includes(prev));
    tries.push({ light, closesWith });
    if (closesWith === undefined) return { prev, cur, tries, next: light };
  }
  return { prev, cur, tries, next: -1 };
}

/** `walkStraight(from, first, steps)`: the steps taken, each with its `straightAhead`. */
function walkStraight(adj: Map<number, number[]>, from: number, first: number, steps: number): { path: number[]; steps: StraightStep[] } {
  const path = [from, first];
  const out: StraightStep[] = [];
  let prev = from;
  let cur = first;
  for (let step = 1; step < steps; step++) {
    const s = straightAhead(adj, prev, cur);
    out.push(s);
    [prev, cur] = [cur, s.next];
    path.push(cur);
    if (cur === -1) break;
  }
  return { path, steps: out };
}

export interface StraightModel {
  kind: "straight";
  half: number;
  corner: number;
  /** From the corner along the border to `borderMiddle`, then in from it to the middle. */
  border: { path: number[]; steps: StraightStep[] };
  /** `neighborWithDegree(borderMiddle, 4)`: the neighbours it looked at, with their degree. */
  inwardsTries: { light: number; degree: number }[];
  inwards: number;
  inner: { path: number[]; steps: StraightStep[] };
  answer: number;
}

/** `day6-1-reference.ts`: from the first corner, half the side straight along the border, turn in, half again. */
export function straight(wires: Wires): StraightModel {
  const adj = wires.adj;
  const half = (Math.round(Math.sqrt(adj.size)) - 1) / 2;
  const corner = [...adj].find(([, n]) => n.length === 2)?.[0] ?? -1;
  const border = walkStraight(adj, corner, adj.get(corner)![0]!, half);
  const borderMiddle = border.path.at(-1)!;
  const inwardsTries: StraightModel["inwardsTries"] = [];
  let inwards = -1;
  for (const light of adj.get(borderMiddle)!) {
    inwardsTries.push({ light, degree: adj.get(light)!.length });
    if (adj.get(light)!.length === 4) {
      inwards = light;
      break;
    }
  }
  const inner = walkStraight(adj, borderMiddle, inwards, half);
  return { kind: "straight", half, corner, border, inwardsTries, inwards, inner, answer: inner.path.at(-1)! };
}

export interface Ray {
  id: number;
  /** Lights from `id` straight to the border (just `id` when it is on the border). */
  path: number[];
  steps: number;
  /** The border place it arrives at, and that cell. */
  arrivalPlace: number;
  arrival: Point;
  /** The cell in the reference's own frame. */
  at: Point;
}

export interface SymmetryTry {
  /** The linear map, as [xx, xy, yx, yy]. */
  map: readonly [number, number, number, number];
  /** What `every` checked, in order: each other anchor's offset after the map, and whether it fits. */
  checks: { id: number; mapped: Point; wanted: Point; fits: boolean }[];
}

export interface FrameModel {
  kind: "frame";
  side: number;
  /** The border, once around from the corner: light → place. */
  lap: number[];
  /** `positionOf` for 1, 2, 3 (the anchors, in order), then for the target. */
  rays: Ray[];
  tries: SymmetryTry[];
  /** The symmetry `find` returned, or −1. */
  chosen: number;
  answer?: Point;
}

/** The reference's 8 symmetries, in its order: the four rotations, then the four reflections. */
export const SYMMETRIES = [
  [1, 0, 0, 1],
  [0, -1, 1, 0],
  [-1, 0, 0, -1],
  [0, 1, -1, 0],
  [-1, 0, 0, 1],
  [1, 0, 0, -1],
  [0, 1, 1, 0],
  [0, -1, -1, 0],
] as const;

/** `day6-2-reference.ts`: walk the border once, go straight from each light to the border, find the symmetry. */
export function frame(wires: Wires): FrameModel {
  const adj = wires.adj;
  const side = Math.round(Math.sqrt(adj.size));
  const last = side - 1;
  const corner = [...adj].find(([, n]) => n.length === 2)?.[0] ?? -1;
  const lap = [corner];
  const placeOf = new Map<number, number>([[corner, 0]]);
  let prev = corner;
  let cur = adj.get(corner)![0]!;
  while (cur !== corner && cur !== undefined) {
    placeOf.set(cur, lap.length);
    lap.push(cur);
    const next = adj.get(cur)!.find((l) => l !== prev && adj.get(l)!.length < 4);
    [prev, cur] = [cur, next!];
  }
  const borderCell = (place: number): Point => {
    const along = place % last;
    switch (Math.floor(place / last)) {
      case 0:
        return [along, 0];
      case 1:
        return [last, along];
      case 2:
        return [last - along, last];
      default:
        return [0, last - along];
    }
  };
  const locate = (id: number): Ray => {
    const place = placeOf.get(id);
    if (place !== undefined) return { id, path: [id], steps: 0, arrivalPlace: place, arrival: borderCell(place), at: borderCell(place) };
    const path = [id];
    let p = id;
    let c = adj.get(id)![0]!;
    let steps = 1;
    path.push(c);
    while (!placeOf.has(c)) {
      const s = straightAhead(adj, p, c);
      [p, c] = [c, s.next];
      path.push(c);
      steps++;
    }
    const arrivalPlace = placeOf.get(c)!;
    const arrival = borderCell(arrivalPlace);
    const at: Point = arrival[1] === 0 ? [arrival[0], steps] : arrival[0] === last ? [last - steps, arrival[1]] : arrival[1] === last ? [arrival[0], last - steps] : [steps, arrival[1]];
    return { id, path, steps, arrivalPlace, arrival, at };
  };
  const rays = SHAPE.anchors.map(([id]) => locate(id));
  const [origin, ...others] = rays.map((r, k) => ({ id: r.id, at: [SHAPE.anchors[k]![1], SHAPE.anchors[k]![2]] as Point, placedAt: r.at }));
  const offset = (p: Point): Point => [p[0] - origin!.placedAt[0], p[1] - origin!.placedAt[1]];
  const apply = (m: readonly number[], p: Point): Point => [m[0]! * p[0] + m[1]! * p[1], m[2]! * p[0] + m[3]! * p[1]];
  const tries: SymmetryTry[] = [];
  let chosen = -1;
  for (let k = 0; k < SYMMETRIES.length; k++) {
    const map = SYMMETRIES[k]!;
    const checks: SymmetryTry["checks"] = [];
    let ok = true;
    for (const o of others) {
      const mapped = apply(map, offset(o.placedAt));
      const wanted: Point = [o.at[0] - origin!.at[0], o.at[1] - origin!.at[1]];
      const fits = mapped[0] === wanted[0] && mapped[1] === wanted[1];
      checks.push({ id: o.id, mapped, wanted, fits });
      if (!fits) {
        ok = false;
        break;
      }
    }
    tries.push({ map, checks });
    if (ok) {
      chosen = k;
      break;
    }
  }
  let answer: Point | undefined;
  if (chosen >= 0) {
    const target = locate(SHAPE.target);
    rays.push(target);
    const m = apply(SYMMETRIES[chosen]!, offset(target.at));
    answer = [origin!.at[0] + m[0], origin!.at[1] + m[1]];
  }
  return { kind: "frame", side, lap, rays, tries, chosen, answer };
}

// --- by variant ------------------------------------------------------------------

export type Day6Model = PeelModel | WalkModel | BuildModel | DiamondModel | StraightModel | FrameModel;

/** The model for a part and the solution shown (`""` is Aleix's). */
export function solve(text: string, part: Part, variant: string): { wires: Wires; layout: Layout; model: Day6Model } {
  const wires = parseWires(text);
  const layout = layoutOf(wires.adj);
  if (part === 1) return { wires, layout, model: variant === "arnau" ? walk(wires) : variant === "reference" ? straight(wires) : peel(wires) };
  return { wires, layout, model: variant === "arnau" ? diamond(wires) : variant === "reference" ? frame(wires) : build(wires) };
}
