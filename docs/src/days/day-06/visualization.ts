/**
 * Day 6, replayed as each file runs it.
 *
 * The plane shows the lights where they really sit in the square grid (the
 * code doesn't know that yet; the drawing does). First the wires appear line
 * by line as the file reads the manual into its map. Then each file goes its
 * own way, and the panel on the right holds what its code holds:
 *
 * - Aleix's part 1 peels: each pass of `while (lights.size > 1)` filters every
 *   entry with `value.size < 4` (the outer ring), then `removeLight` unhooks
 *   them one by one, so the grid shrinks ring by ring to the middle.
 * - Arnau's part 1 walks: `firstCorner` is the first entry with 2 connections,
 *   then each `step` crosses out the `farSides`, keeps the two `nearSides` and
 *   `find`s the light both of them touch: the next corner, one diagonal in.
 * - Aleix's part 2 builds his own `grid`: the corner top-left, the first row
 *   along the border, every next row under the one above (the plane is his
 *   grid, i down and j across). Then `findPosition` scans it row by row for
 *   1, 2, 3 and 2026, the code prints the four positions, and the notebook
 *   does the rest as he did by hand: k = (B'−A')/(B−A), D' = A' − (A−D)·k.
 * - Arnau's part 2 searches from 2026 in a diamond (the plane is on part 2's
 *   coordinates): every light gets its pair from the "clever formula", and on
 *   reaching each of 1, 2 and 3 the 8 places 2026 could be are marked; only
 *   the ones every reference agrees on stay in `finalCandidates`.
 * - The reference's part 1 walks an L: from the corner, `half` lights
 *   straight along the border (each `straightAhead` skips the neighbour that
 *   closes a square with `prev`, drawn dashed), turns to the 4-wire
 *   neighbour and goes `half` lights straight again.
 * - The reference's part 2 (the plane is its own frame) numbers the border
 *   once around (`borderPlaces`), sends a straight ray from 1, 2, 3 and 2026
 *   to the border to place each one, and tries the 8 `SYMMETRIES` in order
 *   until the offsets 1→2 and 1→3 fit.
 *
 * On the samples every check is a step of its own; on a random input whole
 * passes, rows and layers are swept and the auto speed takes over. Drawn from
 * the timeline position alone, so it can be scrubbed. Blueprint style.
 *
 * Sounds: a tick per check, a pop per light placed or visited, a coin per
 * corner, find or reference, a whoosh per pass, and a bass drop and a
 * jackpot on the answer.
 */
import type { Part } from "../../domain/day";
import { scaleStep, type SoundCue } from "../../domain/sound";
import { defineVisualization, type Chapter, type Trace } from "../../domain/visualization";
import { SHAPE } from "./generator";
import {
  anchoredLayout,
  solve,
  SYMMETRIES,
  type BuildModel,
  type Day6Model,
  type DiamondModel,
  type FrameModel,
  type PeelModel,
  type StraightModel,
  type StraightStep,
  type Point,
  type WalkModel,
  type Wires,
} from "./model";
import sample1 from "./sample.txt?raw";
import sample2 from "./sample-2.txt?raw";

const PAD = 16;
const HUD_Y = 20;
const TOP = 40;

// Timing, in timeline seconds at 1×.
const INTRO = 0.6;
const OUTRO = 2.6;
/** Real seconds the run takes to slow down by a factor of e before the answer. */
const BRAKE = 1 / Math.log(256);

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const ease = (p: number) => (p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2);
const fmt = (n: number) => n.toLocaleString("en-US");
const pt = (p: Point | undefined) => (p ? `[${p[0]}, ${p[1]}]` : "undefined");
const list = (xs: readonly number[], max = 6) => `[${xs.slice(0, max).join(",")}${xs.length > max ? `,…+${xs.length - max}` : ""}]`;
const num = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(2));

// --- the code lines the trace points at ------------------------------------------

/** The lines of each file the trace highlights, each found exactly once in it. By `part:variant`. */
export const CODE = {
  "1:": {
    read: "addOrCreateConnection(lights, current, connections);",
    back: "addOrCreateConnection(lights, connection, [current]);",
    loop: "while (lights.size > 1) {",
    filter: ".filter(([_key, value]) => value.size < 4)",
    remove: "removeLight(lights, key);",
    unhook: "map.get(link)?.delete(lightIndex);",
    end: "console.log(lights.keys().toArray()[0]);",
  },
  "1:arnau": {
    read: "const lightConnections = instruction.match(/\\d+/g)?.map(Number) ?? [];",
    push: "else connections.get(connectedLight)!.push(mainLight);",
    size: "const squareSide = Math.sqrt(connections.size);",
    steps: "const steps = (squareSide-1)/2",
    corner: "const firstCorner = [...connections].find(a=>a[1].length===2)?.[0] ?? -1;",
    loop: "for(let i = 0; i < steps; i++) nextCorner = step(nextCorner[0],nextCorner[1]);",
    near: "const nearSides = connections.get(corner)?.filter(a=>!farSides?.includes(a));",
    two: "if (nearSides?.length !== 2) return [-1,[]];",
    find: "const nextCorner = connectionsSide1?.find(a=>a!=corner && connectionsSide2?.includes(a))??-1;",
    ret: "return [nextCorner,nearSides];",
    end: "console.log(nextCorner[0]);",
  },
  "2:": {
    read: "addOrCreateConnection(lights, current, connections);",
    back: "addOrCreateConnection(lights, connection, [current]);",
    side: "const boxSide = Math.sqrt(lights.size);",
    corners: ".filter(l => l[1].size === 2)",
    first: "place(grid, placed, i, j, startingEdge[0]);",
    second: "place(grid, placed, i, j + 1, startingEdge[1].values().next().value!);",
    border: ".find(l => !placed.has(l) && lights.get(l)!.size < 4)!;",
    placeNext: "place(grid, placed, i, j, next);",
    below: ".find(l => !placed.has(l))!;",
    placeBelow: "place(grid, placed, i, j, below);",
    find: [
      "const position1 = findPosition(grid, 1);",
      "const position2 = findPosition(grid, 2);",
      "const position3 = findPosition(grid, 3);",
      "const position2026 = findPosition(grid, 2026);",
    ],
    match: "if (grid[i][j] === findNumber) return [i, j];",
    thrown: "throw new Error('Number not found!');",
    print: "console.log(position1, position2, position3, position2026);",
    hand: "// Since here I continued with maths.",
  },
  "2:arnau": {
    read: "const lightConnections = instruction.match(/\\d+/g)?.map(Number) ?? [];",
    push: "else connections.get(connectedLight)!.push(mainLight);",
    init: "toComputeLights.set(auxiliarCenter,[0,0]); // initialize",
    loop: "while(finalCandidates.size !== 1){",
    layer: "const computingLights = [...toComputeLights]",
    filter: "connections.get(fatherLight[0])!.filter(neighbourLight=>!computedLights.has(neighbourLight))",
    rule: {
      new: "toComputeLights.set(newLight,[fatherLightPos[0]+1,fatherLightPos[1]]);",
      edge: "toComputeLights.set(newLight,[computedLightPos[0]-1,computedLightPos[1]+1])",
      vertex: "toComputeLights.set(newLight,[computedLightPos[0]-1,fatherLightPos[1]+1])",
      kept: "else if (computedLightPos![0] > fatherLightPos[0])",
    },
    computed: "computedLights.set(fatherLight[0],fatherLight[1]);",
    hit: "if(references.has(fatherLight[0])) { // if a reference has been found",
    candidates: "let auxCandidates = [ // 8 posible rotations and flips",
    first: "if (foundReferences.size === 1){",
    keep: "auxCandidates = auxCandidates.filter(a=>finalCandidates.has(a[0]*cordenatecompresor+a[1]))",
    decode: "const x = Math.trunc([...finalCandidates][0]/cordenatecompresor);",
    end: "console.log(x,y);",
  },
  "1:reference": {
    read: "const code = i < manual.length ? manual.charCodeAt(i) : NEWLINE;",
    connect: "else connect(head, indexFor(id));",
    half: "const half = (Math.round(Math.sqrt(wiring.count)) - 1) / 2;",
    corner: "const corner = wiring.degree.indexOf(2);",
    border: "const borderMiddle = walkStraight(wiring, corner, wiring.neighbors[corner * SLOTS], half);",
    step: "for (let step = 1; step < steps; step++) [prev, cur] = [cur, straightAhead(wiring, prev, cur)];",
    closes: "if (corner !== cur && isLinked(wiring, corner, prev)) return true;",
    ahead: "if (light !== prev && !closesSquareWithPrev(light)) return light;",
    inwards: "const inwards = neighborWithDegree(wiring, borderMiddle, SLOTS);",
    inner: "return wiring.idAt[walkStraight(wiring, borderMiddle, inwards, half)];",
    end: "console.log(solve(input));",
  },
  "2:reference": {
    read: "const code = i < manual.length ? manual.charCodeAt(i) : NEWLINE;",
    connect: "else connect(head, indexOf(id));",
    side: "const side = Math.round(Math.sqrt(wiring.count));",
    lap: "borderPlaces[cur] = place;",
    onBorder: "if (light !== prev && degree[light] < SLOTS) return light;",
    anchors: "const [origin, ...others] = anchors.map(({ id, at }) => ({ at, placedAt: positionOf(id) }));",
    isBorder: "if (borderPlaces[light] >= 0) return borderCell(borderPlaces[light], side);",
    ray: "[prev, cur] = [cur, straightAhead(wiring, prev, cur)];",
    arrival: "const arrival = borderCell(borderPlaces[cur], side);",
    find: "const symmetry = SYMMETRIES.find((map) =>",
    every: "others.every(({ at, placedAt }) => equals(apply(map, offset(placedAt)), minus(at, origin.at))),",
    target: "return plus(origin.at, apply(symmetry, offset(positionOf(targetId))));",
    end: "console.log(`${x},${y}`);",
  },
} as const;

// --- the schedule ------------------------------------------------------------------

type Kind =
  | "intro"
  | "read"
  | "answer"
  // peel
  | "filter"
  | "remove"
  // walk
  | "size"
  | "scan"
  | "near"
  | "check"
  | "next"
  // build
  | "corners"
  | "place"
  | "row"
  | "find"
  | "print"
  | "hand"
  // diamond
  | "init"
  | "visit"
  | "layer"
  | "hit"
  | "decode"
  // straight (reference, part 1)
  | "corner"
  | "move"
  | "ahead"
  | "turn"
  // frame (reference, part 2)
  | "lap"
  | "ray"
  | "symmetry"
  | "target";

/** Counters every beat carries at its start and end: how far the file has got. */
type Counter = "lines" | "checks" | "removed" | "scan" | "placed" | "scanned" | "visits" | "notes" | "path" | "lapped";

interface Beat {
  kind: Kind;
  start: number;
  dur: number;
  /** Shown check by check (sample) or swept in one go. */
  detail: boolean;
  /** The round, step, placement, find, layer or visit the beat belongs to. */
  i: number;
  /** A check, removal or line inside it, when the beat is one of them. */
  j: number;
  speed: number;
  from: Record<Counter, number>;
  to: Record<Counter, number>;
  chapter?: string;
}

interface Schedule {
  beats: Beat[];
  starts: Float64Array;
  /** When the answer appears. */
  answerAt: number;
  duration: number;
}

class Builder {
  beats: Beat[] = [];
  t = 0;
  sweeps = 0;
  cur: Record<Counter, number> = { lines: 0, checks: 0, removed: 0, scan: 0, placed: 0, scanned: 0, visits: 0, notes: 0, path: 0, lapped: 0 };

  add(kind: Kind, dur: number, opts: { detail?: boolean; i?: number; j?: number; chapter?: string; set?: Partial<Record<Counter, number>>; speed?: number } = {}) {
    const from = { ...this.cur };
    for (const [k, v] of Object.entries(opts.set ?? {})) this.cur[k as Counter] = v;
    const detail = opts.detail ?? true;
    const speed = opts.speed ?? (detail ? 1 : Math.min(48, 1 + (this.sweeps++ / 10) ** 2));
    this.beats.push({ kind, start: this.t, dur, detail, i: opts.i ?? -1, j: opts.j ?? -1, speed, from, to: { ...this.cur }, chapter: opts.chapter });
    this.t += dur;
  }

  /** Reading the manual: line by line on a sample with few lines, in one sweep otherwise. */
  read(wires: Wires) {
    const n = wires.lines.length;
    if (n <= 12) wires.lines.forEach((_, j) => this.add("read", 0.55, { j, set: { lines: j + 1 }, chapter: j === 0 ? "Read" : undefined }));
    else this.add("read", 3, { detail: false, set: { lines: n }, chapter: "Read", speed: 2 });
  }

  done(): Schedule {
    const answerAt = this.t;
    this.add("answer", OUTRO, { chapter: "Answer" });
    return { beats: this.beats, starts: Float64Array.from(this.beats.map((b) => b.start)), answerAt, duration: this.t };
  }
}

function schedulePeel(wires: Wires, m: PeelModel): Schedule {
  const b = new Builder();
  b.add("intro", INTRO, { chapter: "Start" });
  b.read(wires);
  const small = wires.adj.size <= 25;
  m.rounds.forEach((round, r) => {
    const label = `Ring ${r + 1}`;
    if (small) {
      round.checks.forEach((_, j) => b.add("filter", 0.5, { i: r, j, set: { checks: b.cur.checks + 1 }, chapter: j === 0 ? label : undefined }));
      round.edge.forEach((_, j) => b.add("remove", 0.45, { i: r, j, set: { removed: b.cur.removed + 1 } }));
    } else {
      b.add("filter", 1.2, { detail: false, i: r, set: { checks: b.cur.checks + round.checks.length }, chapter: r % 4 === 0 ? label : undefined });
      b.add("remove", 0.9, { detail: false, i: r, set: { removed: b.cur.removed + round.edge.length } });
    }
  });
  return b.done();
}

function scheduleWalk(wires: Wires, m: WalkModel): Schedule {
  const b = new Builder();
  const small = wires.adj.size <= 25;
  b.add("intro", INTRO, { chapter: "Start" });
  b.read(wires);
  b.add("size", 1.1, { chapter: "Corner" });
  if (small || m.cornerScan.length <= 6) m.cornerScan.forEach((_, j) => b.add("scan", 0.45, { j, set: { scan: j + 1 } }));
  else b.add("scan", 1.4, { detail: false, set: { scan: m.cornerScan.length } });
  m.walk.forEach((step, i) => {
    const detail = small || i < 2;
    const chapter = i === 0 ? "Steps" : undefined;
    b.add("near", detail ? 0.9 : 0.5, { i, chapter, detail, speed: detail ? 1 : undefined });
    if (detail) step.checks.forEach((_, j) => b.add("check", 0.55, { i, j }));
    else b.add("check", 0.5, { i, detail: false });
    b.add("next", detail ? 0.6 : 0.35, { i, detail, speed: detail ? 1 : undefined });
  });
  return b.done();
}

function scheduleBuild(wires: Wires, m: BuildModel): Schedule {
  const b = new Builder();
  b.add("intro", INTRO, { chapter: "Start" });
  b.read(wires);
  b.add("corners", 1.3, { chapter: "Grid" });
  const side = m.boxSide;
  const firstRow = m.placements.filter((p) => p.i === 0);
  firstRow.forEach((_, k) => {
    const detail = k < 5;
    b.add("place", detail ? 0.75 : 0.32, { i: k, detail, set: { placed: k + 1 }, chapter: k === 2 ? "Row 0" : undefined, speed: detail ? 1 : undefined });
  });
  for (let i = 1; i < side; i++) {
    const done = Math.min(m.placements.length, (i + 1) * side);
    if (done <= b.cur.placed) break;
    b.add("row", i <= 2 ? 1.1 : 0.55, { i, detail: false, set: { placed: done }, chapter: i === 1 ? "Rows below" : undefined });
  }
  m.finds.forEach((f, i) => b.add("find", 1.6, { i, detail: false, set: { scanned: f.scanned }, chapter: i === 0 ? "findPosition" : undefined, speed: 1 + f.scanned / 400 }));
  if (m.hand) {
    b.add("print", 1.4, { chapter: "Print" });
    for (let k = 0; k < HAND_LINES; k++) b.add("hand", k === HAND_LINES - 1 ? 1.6 : 1.1, { i: k, set: { notes: k + 1 }, chapter: k === 0 ? "By hand" : undefined });
  }
  return b.done();
}

function scheduleDiamond(wires: Wires, m: DiamondModel): Schedule {
  const b = new Builder();
  b.add("intro", INTRO, { chapter: "Start" });
  b.read(wires);
  b.add("init", 1, { chapter: "Search" });
  for (let layer = 0; layer + 1 < m.layerStarts.length; layer++) {
    const start = m.layerStarts[layer]!;
    const end = m.layerStarts[layer + 1]!;
    if (layer < 2) {
      for (let v = start; v < end; v++) {
        b.add("visit", 0.8, { i: v, set: { visits: v + 1 } });
        if (m.visits[v]!.hit) b.add("hit", 2.4, { i: v });
      }
      continue;
    }
    // Sweep the layer, stopping at each reference it reaches.
    let from = start;
    for (let v = start; v < end; v++) {
      if (!m.visits[v]!.hit) continue;
      if (v + 1 > from) b.add("layer", 0.5 * ((v + 1 - from) / (end - start)) + 0.05, { i: layer, detail: false, set: { visits: v + 1 } });
      b.add("hit", 2.4, { i: v, chapter: `Reference ${m.visits[v]!.hit!.id}` });
      from = v + 1;
    }
    if (end > from) b.add("layer", 0.5 * ((end - from) / (end - start)) + 0.05, { i: layer, detail: false, set: { visits: end } });
  }
  if (m.answer) b.add("decode", 1.4, { chapter: "Decode" });
  return b.done();
}

/** The reference's L: the lights of both walks, and which `straightAhead` reached each. */
function lPath(m: StraightModel): { lights: number[]; step: (StraightStep | undefined)[] } {
  const lights = [...m.border.path, ...m.inner.path.slice(1)];
  const step: (StraightStep | undefined)[] = [undefined, undefined, ...m.border.steps, undefined, ...m.inner.steps];
  return { lights, step };
}

function scheduleStraight(wires: Wires, m: StraightModel): Schedule {
  const b = new Builder();
  b.add("intro", INTRO, { chapter: "Start" });
  b.read(wires);
  b.add("size", 0.9, { chapter: "Corner" });
  b.add("corner", 0.9, { set: { path: 1 } });
  const { lights, step } = lPath(m);
  let detailLeft = 3;
  const borderEnd = m.border.path.length;
  for (let k = 1; k < lights.length; k++) {
    if (k === borderEnd) b.add("turn", 1.2, { chapter: "Inwards", set: { path: k + 1 } });
    else if (!step[k]) b.add("move", 0.7, { chapter: k === 1 ? "Border" : undefined, set: { path: k + 1 } });
    else {
      const detail = detailLeft-- > 0;
      b.add("ahead", detail ? 1.1 : 0.4, { i: k, detail, set: { path: k + 1 }, speed: detail ? 1 : undefined });
    }
  }
  return b.done();
}

function scheduleFrame(wires: Wires, m: FrameModel): Schedule {
  const b = new Builder();
  b.add("intro", INTRO, { chapter: "Start" });
  b.read(wires);
  b.add("size", 0.9, { chapter: "Border" });
  const sides = 4;
  for (let s = 1; s <= sides; s++) b.add("lap", 1, { i: s - 1, detail: false, set: { lapped: Math.round((m.lap.length * s) / sides) }, speed: 1 + s / 2 });
  m.rays.forEach((r, i) => {
    if (i === 3) {
      m.tries.forEach((_, k) => b.add("symmetry", 0.9, { i: k, chapter: k === 0 ? "Symmetry" : undefined }));
    }
    b.add("ray", r.steps === 0 ? 1 : 1.2 + Math.min(1.2, r.steps * 0.06), { i, chapter: i === 0 ? "positionOf" : i === 3 ? "Target" : undefined });
  });
  if (m.rays.length <= 3) m.tries.forEach((_, k) => b.add("symmetry", 0.9, { i: k, chapter: k === 0 ? "Symmetry" : undefined }));
  if (m.answer) b.add("target", 1.4);
  return b.done();
}

function beatAt(s: Schedule, t: number): { beat: Beat; frac: number; k: number } {
  let lo = 0;
  let hi = s.starts.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (s.starts[mid]! <= t) lo = mid + 1;
    else hi = mid;
  }
  const k = Math.max(0, lo - 1);
  const beat = s.beats[k]!;
  return { beat, frac: clamp((t - beat.start) / beat.dur, 0, 1), k };
}

/** A counter's value at a point of a beat: it grows while the beat plays. */
function count(beat: Beat, frac: number, key: Counter): number {
  const a = beat.from[key];
  const z = beat.to[key];
  return a === z ? a : Math.floor(a + (z - a) * frac);
}

function autoSpeedOf(s: Schedule): (t: number) => number {
  return (t) => {
    if (t >= s.answerAt) return 1;
    const { beat } = beatAt(s, t);
    return Math.min(beat.speed, 1 + Math.max(0, s.answerAt - t) / BRAKE);
  };
}

// --- theme and scene --------------------------------------------------------------

interface Theme {
  surface: string;
  border: string;
  text: string;
  muted: string;
  accent: string;
  inkSoft: string;
  inkTint: string;
  gridDot: string;
  font: string;
}

function readTheme(canvas: HTMLCanvasElement): Theme {
  const styles = getComputedStyle(canvas);
  const v = (name: string, fallback: string) => styles.getPropertyValue(name).trim() || fallback;
  return {
    surface: v("--surface", "#ffffff"),
    border: v("--border", "#ebe9f2"),
    text: v("--text", "#1e1b2e"),
    muted: v("--muted", "#625e75"),
    accent: v("--accent", "#2b45f5"),
    inkSoft: v("--ink-soft", "#c3ccff"),
    inkTint: v("--ink-tint", "#edf0ff"),
    gridDot: v("--grid-dot", "#dfe4f7"),
    font: styles.fontFamily || "monospace",
  };
}

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface Frame {
  plane: Rect;
  side: Rect;
}

function frameOf(width: number, height: number): Frame {
  if (width < 640) {
    const sideH = 190;
    return { plane: { x: PAD, y: TOP, w: width - 2 * PAD, h: height - TOP - sideH - 2 * PAD }, side: { x: PAD, y: height - PAD - sideH, w: width - 2 * PAD, h: sideH } };
  }
  const sideW = clamp(width * 0.32, 230, 340);
  return { plane: { x: PAD, y: TOP, w: width - sideW - 3 * PAD, h: height - TOP - PAD - 18 }, side: { x: width - PAD - sideW, y: TOP, w: sideW, h: height - TOP - PAD } };
}

interface Scene extends Frame {
  ctx: CanvasRenderingContext2D;
  theme: Theme;
  width: number;
  height: number;
  part: Part;
  variant: string;
  wires: Wires;
  /** Each wire with the index of the line that reads it. */
  wireList: { a: number; b: number; line: number }[];
  /** Where each light is drawn, in plane units. */
  pos: Map<number, Point>;
  /** The plane's extent, in plane units. */
  bounds: { x0: number; y0: number; x1: number; y1: number };
  /** Plane units are part 2's coordinates (Arnau's part 2), so axes get numbers. */
  coords: boolean;
  model: Day6Model;
  schedule: Schedule;
  status(text: string): void;
}

/** Plane geometry: the cell size and where a plane point lands on the canvas. */
function geo(scene: Scene) {
  const { plane, bounds } = scene;
  const spanX = bounds.x1 - bounds.x0 + 1;
  const spanY = bounds.y1 - bounds.y0 + 1;
  const cell = Math.max(2, Math.min(plane.w / spanX, plane.h / spanY));
  const ox = plane.x + (plane.w - spanX * cell) / 2;
  const oy = plane.y + (plane.h - spanY * cell) / 2;
  return { cell, at: (p: Point) => [ox + (p[0] - bounds.x0 + 0.5) * cell, oy + (p[1] - bounds.y0 + 0.5) * cell] as const, ox, oy, spanX, spanY };
}

// --- drawing helpers ------------------------------------------------------------------

function drawLabel(scene: Scene, text: string, x: number, y: number, align: "left" | "right" | "center", color: string, size = 10) {
  const { ctx, theme } = scene;
  ctx.font = `${size}px ${theme.font}`;
  const w = ctx.measureText(text).width + 8;
  const h = size + 5;
  const left = clamp(align === "left" ? x : align === "right" ? x - w : x - w / 2, 2, scene.width - w - 2);
  y = clamp(y, h / 2 + 2, scene.height - h / 2 - 2);
  ctx.globalAlpha = 0.88;
  ctx.fillStyle = theme.surface;
  ctx.beginPath();
  ctx.roundRect(left, y - h / 2, w, h, 4);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = color;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(text, left + 4, y + 0.5);
}

/** Text rows in the side panel, from the top. */
class Rows {
  y: number;
  constructor(
    private scene: Scene,
    private x = scene.side.x + 12,
  ) {
    this.y = scene.side.y + 18;
  }
  line(text: string, color = this.scene.theme.text, size = 11, bold = false) {
    const { ctx, theme, side } = this.scene;
    if (this.y > side.y + side.h - 8) return;
    ctx.font = `${bold ? "700 " : ""}${size}px ${theme.font}`;
    ctx.fillStyle = color;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    let shown = text;
    const max = side.w - 24;
    while (shown.length > 4 && ctx.measureText(shown).width > max) shown = shown.slice(0, -2);
    if (shown !== text) shown = `${shown.slice(0, -1)}…`;
    ctx.fillText(shown, this.x, this.y);
    this.y += size + 7;
  }
  gap(h = 6) {
    this.y += h;
  }
}

function drawSidePanel(scene: Scene, title: string) {
  const { ctx, theme, side } = scene;
  ctx.fillStyle = theme.surface;
  ctx.strokeStyle = theme.border;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(side.x, side.y, side.w, side.h, 8);
  ctx.fill();
  ctx.stroke();
  const rows = new Rows(scene);
  rows.line(title, theme.muted, 10);
  rows.gap(2);
  return rows;
}

function drawDots(scene: Scene) {
  const { ctx, theme, plane } = scene;
  const g = geo(scene);
  if (g.cell < 10) return;
  ctx.fillStyle = theme.gridDot;
  for (let gx = 0; gx <= g.spanX; gx++) {
    for (let gy = 0; gy <= g.spanY; gy++) {
      const x = g.ox + gx * g.cell;
      const y = g.oy + gy * g.cell;
      if (x < plane.x - 1 || y < plane.y - 1 || x > plane.x + plane.w + 1 || y > plane.y + plane.h + 1) continue;
      ctx.fillRect(x - 0.5, y - 0.5, 1, 1);
    }
  }
}

type LightStyle = "ghost" | "plain" | "pale" | "solid" | "accent" | "muted";

/** Wires and lights: `wireOn` says which wires show, `style` how each light looks. */
function drawGrid(scene: Scene, linesRead: number, wireOn: (a: number, b: number) => boolean, style: (id: number) => LightStyle) {
  const { ctx, theme, wireList, pos } = scene;
  const g = geo(scene);
  ctx.strokeStyle = theme.inkSoft;
  ctx.lineWidth = g.cell > 16 ? 1.5 : 1;
  ctx.beginPath();
  for (const w of wireList) {
    if (w.line >= linesRead || !wireOn(w.a, w.b)) continue;
    const pa = pos.get(w.a);
    const pb = pos.get(w.b);
    if (!pa || !pb) continue;
    const [ax, ay] = g.at(pa);
    const [bx, by] = g.at(pb);
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
  }
  ctx.stroke();
  const r = clamp(g.cell * 0.2, 1.3, 11);
  const paths: Record<LightStyle, Path2D> = { ghost: new Path2D(), plain: new Path2D(), pale: new Path2D(), solid: new Path2D(), accent: new Path2D(), muted: new Path2D() };
  for (const [id, p] of pos) {
    const s = style(id);
    const [x, y] = g.at(p);
    paths[s].moveTo(x + r, y);
    paths[s].arc(x, y, r, 0, Math.PI * 2);
  }
  ctx.lineWidth = 1;
  ctx.strokeStyle = theme.border;
  ctx.stroke(paths.ghost);
  ctx.fillStyle = theme.muted;
  ctx.globalAlpha = 0.45;
  ctx.fill(paths.muted);
  ctx.globalAlpha = 1;
  ctx.fillStyle = theme.text;
  ctx.fill(paths.plain);
  ctx.fillStyle = theme.inkSoft;
  ctx.fill(paths.pale);
  ctx.strokeStyle = theme.accent;
  ctx.stroke(paths.pale);
  ctx.fillStyle = theme.accent;
  ctx.globalAlpha = 0.55;
  ctx.fill(paths.solid);
  ctx.globalAlpha = 1;
  ctx.fill(paths.accent);
  // IDs on big cells (the samples).
  if (g.cell >= 30) {
    ctx.font = `${Math.round(clamp(g.cell * 0.18, 9, 13))}px ${theme.font}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "bottom";
    for (const [id, p] of pos) {
      if (style(id) === "ghost") continue;
      const [x, y] = g.at(p);
      ctx.fillStyle = theme.muted;
      ctx.fillText(String(id), x + r + 2, y - r - 1);
    }
  }
}

function ring(scene: Scene, id: number, color: string, width = 2, scale = 1.9) {
  const p = scene.pos.get(id);
  if (!p) return;
  const g = geo(scene);
  const [x, y] = g.at(p);
  const { ctx } = scene;
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.arc(x, y, clamp(g.cell * 0.2, 1.3, 11) * scale + 2, 0, Math.PI * 2);
  ctx.stroke();
}

function tag(scene: Scene, id: number, text: string, color: string, dy = -1) {
  const p = scene.pos.get(id);
  if (!p) return;
  const g = geo(scene);
  const [x, y] = g.at(p);
  drawLabel(scene, text, x, y + dy * (clamp(g.cell * 0.2, 1.3, 11) + 12), "center", color);
}

function drawHud(scene: Scene, bits: string[]) {
  const { ctx, theme } = scene;
  ctx.font = `11px ${theme.font}`;
  ctx.fillStyle = theme.muted;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(bits.join(" · "), PAD, HUD_Y);
}

function drawAnswer(scene: Scene, t: number, text: string) {
  const { ctx, theme, plane } = scene;
  const at = scene.schedule.answerAt;
  if (t < at) return;
  const p = ease(clamp((t - at) / 0.6, 0, 1));
  const w = Math.min(plane.w - 20, 300);
  const h = 46;
  const x = plane.x + (plane.w - w) / 2;
  const y = plane.y + plane.h - h - 6;
  ctx.save();
  ctx.globalAlpha = p;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fillStyle = theme.surface;
  ctx.fill();
  ctx.strokeStyle = theme.accent;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = theme.accent;
  ctx.font = `700 17px ${theme.font}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, x + w / 2, y + h / 2 + 1);
  ctx.restore();
}

/** The line being read, on the samples. */
function readRows(scene: Scene, rows: Rows, beat: Beat) {
  const { theme, wires } = scene;
  const n = beat.to.lines;
  rows.line(`${fmt(n)} / ${fmt(wires.lines.length)} lines read`, theme.muted, 10);
  const first = Math.max(0, n - 8);
  for (let i = first; i < n; i++) {
    const l = wires.lines[i]!;
    rows.line(`${l.head}-${l.to.join(",")}`, i === n - 1 ? theme.accent : theme.text, 11, i === n - 1);
  }
}

// --- day6-1-aleix.ts: peel ---------------------------------------------------------------

interface PeelIndex {
  /** Global order of each light's removal. */
  removedAt: Map<number, number>;
  /** Global index of the first check and removal of each round. */
  checkStart: number[];
  removeStart: number[];
}

function peelIndex(m: PeelModel): PeelIndex {
  const removedAt = new Map<number, number>();
  const checkStart: number[] = [];
  const removeStart: number[] = [];
  let c = 0;
  let r = 0;
  for (const round of m.rounds) {
    checkStart.push(c);
    removeStart.push(r);
    c += round.checks.length;
    for (const id of round.edge) removedAt.set(id, r++);
  }
  return { removedAt, checkStart, removeStart };
}

function drawPeel(scene: Scene, t: number, m: PeelModel, idx: PeelIndex) {
  const { theme } = scene;
  const { beat, frac } = beatAt(scene.schedule, t);
  const lines = count(beat, frac, "lines");
  const removed = count(beat, frac, "removed");
  const checks = count(beat, frac, "checks");
  const round = beat.kind === "filter" || beat.kind === "remove" ? beat.i : beat.kind === "answer" ? m.rounds.length - 1 : -1;
  const r = round >= 0 ? m.rounds[round]! : undefined;
  const checked = r ? checks - idx.checkStart[round]! : 0;
  const edgeNow = new Set<number>();
  if (r && (beat.kind === "remove" || beat.kind === "filter")) {
    const upTo = beat.kind === "remove" ? r.checks.length : checked;
    for (let k = 0; k < upTo; k++) if (r.checks[k]!.size < 4) edgeNow.add(r.checks[k]!.light);
  }
  const gone = (id: number) => (idx.removedAt.get(id) ?? Infinity) < removed;
  drawDots(scene);
  drawGrid(
    scene,
    lines,
    (a, b) => !gone(a) && !gone(b),
    (id) => (gone(id) ? "ghost" : edgeNow.has(id) ? "accent" : t >= scene.schedule.answerAt && id === m.answer ? "accent" : "plain"),
  );
  if (beat.kind === "filter" && beat.detail && r) {
    const c = r.checks[beat.j]!;
    ring(scene, c.light, c.size < 4 ? theme.accent : theme.text);
    tag(scene, c.light, `value.size ${c.size} ${c.size < 4 ? "< 4" : "≥ 4"}`, c.size < 4 ? theme.accent : theme.muted);
  }
  if (beat.kind === "remove" && beat.detail && r) {
    const id = r.edge[beat.j]!;
    ring(scene, id, theme.accent);
    tag(scene, id, `removeLight(lights, ${id})`, theme.accent);
  }
  if (t >= scene.schedule.answerAt && m.answer !== undefined) ring(scene, m.answer, theme.accent, 2.5, 2.4);

  // Side panel: what the map holds.
  const alive = scene.wires.adj.size - removed;
  const rows = drawSidePanel(scene, "lights: Map<number, Set<number>>");
  if (beat.kind === "read" || beat.kind === "intro") {
    if (beat.kind === "read") readRows(scene, rows, beat);
  } else {
    rows.line(`lights.size = ${fmt(alive)}`, theme.text, 13, true);
    rows.line(`while (lights.size > 1): pass ${Math.max(1, round + 1)}`, theme.muted, 10);
    rows.gap();
    if (r) {
      rows.line(`edgeLights: ${fmt(edgeNow.size)} with value.size < 4`, theme.accent, 11, true);
      rows.line(`of ${fmt(beat.kind === "remove" ? r.checks.length : checked)} entries checked`, theme.muted, 10);
      rows.gap();
      const shown = beat.detail ? r.checks.slice(0, beat.kind === "filter" ? beat.j + 1 : r.checks.length) : [];
      for (const c of shown.slice(-10)) rows.line(`${c.light}: size ${c.size} ${c.size < 4 ? "→ edgeLights" : ""}`, c.size < 4 ? theme.accent : theme.text, 11);
      if (!beat.detail && beat.kind === "remove") rows.line(`removeLight × ${fmt(r.edge.length)}: the outer ring goes`, theme.text, 11);
    }
    if (t >= scene.schedule.answerAt) {
      rows.gap();
      rows.line(`lights.keys().toArray()[0] = ${m.answer}`, theme.accent, 12, true);
    }
  }
  drawHud(scene, [`${scene.wires.adj.size} LIGHTS`, `${m.rounds.length} PASSES`, round >= 0 ? `PASS ${round + 1}` : "READING"]);
  drawAnswer(scene, t, `middle light = ${m.answer ?? "undefined"}`);
  scene.status(t >= scene.schedule.answerAt ? `Answer: ${m.answer}` : round >= 0 ? `pass ${round + 1} · lights.size ${fmt(alive)}` : `reading · ${fmt(lines)} lines`);
}

function tracePeel(scene: Scene, t: number, m: PeelModel): Trace {
  const code = CODE["1:"];
  const { beat, frac } = beatAt(scene.schedule, t);
  if (beat.kind === "answer") return { line: code.end, vars: { "lights.size": 1, answer: String(m.answer) } };
  if (beat.kind === "intro") return { line: code.read, vars: {} };
  if (beat.kind === "read") {
    const l = scene.wires.lines[Math.max(0, count(beat, frac, "lines") - 1)]!;
    return { line: frac < 0.5 ? code.read : code.back, vars: { current: l.head, connections: list(l.to) } };
  }
  const r = m.rounds[beat.i]!;
  const removed = count(beat, frac, "removed");
  if (beat.kind === "filter") {
    if (beat.detail) {
      const c = r.checks[beat.j]!;
      return { line: beat.j === 0 && frac < 0.3 ? code.loop : code.filter, vars: { "lights.size": scene.wires.adj.size - removed, _key: c.light, "value.size": c.size } };
    }
    return { line: frac < 0.15 ? code.loop : code.filter, vars: { "lights.size": scene.wires.adj.size - removed } };
  }
  const id = beat.detail ? r.edge[beat.j]! : r.edge[Math.min(r.edge.length - 1, Math.floor(frac * r.edge.length))]!;
  return { line: frac < 0.5 ? code.remove : code.unhook, vars: { edgeLights: `${r.edge.length} lights`, key: id, lightIndex: id } };
}

// --- day6-1-arnau.ts: walk ---------------------------------------------------------------

function drawWalk(scene: Scene, t: number, m: WalkModel) {
  const { theme, ctx } = scene;
  const { beat, frac } = beatAt(scene.schedule, t);
  const lines = count(beat, frac, "lines");
  const done = t >= scene.schedule.answerAt;
  const stepI = beat.kind === "near" || beat.kind === "check" || beat.kind === "next" ? beat.i : done ? m.walk.length : -1;
  const step = stepI >= 0 ? m.walk[stepI] : undefined;
  // Corners reached so far.
  const path: number[] = [];
  if (beat.kind !== "intro" && beat.kind !== "read" && beat.kind !== "size" && (beat.kind !== "scan" || count(beat, frac, "scan") === m.cornerScan.length)) {
    if (m.firstCorner !== -1 && (beat.kind !== "scan" || frac > 0.9)) path.push(m.firstCorner);
    const reached = done ? m.walk.length : stepI >= 0 ? stepI + (beat.kind === "next" && frac > 0.5 ? 1 : 0) : 0;
    for (let k = 0; k < reached; k++) if (m.walk[k]!.next !== -1) path.push(m.walk[k]!.next);
  }
  const near = new Set(step && beat.kind !== "near" ? step.nearSides : step && frac > 0.5 ? step.nearSides : []);
  const far = new Set(step ? step.farSides : []);
  drawDots(scene);
  drawGrid(
    scene,
    lines,
    () => true,
    (id) => (path.includes(id) ? "accent" : near.has(id) ? "solid" : far.has(id) ? "muted" : "plain"),
  );
  // The diagonal walked.
  if (path.length > 1) {
    const g = geo(scene);
    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    path.forEach((id, k) => {
      const [x, y] = g.at(scene.pos.get(id)!);
      if (k === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
  }
  if (beat.kind === "scan") {
    const s = m.cornerScan[Math.max(0, count(beat, frac, "scan") - 1)]!;
    ring(scene, s.light, s.length === 2 ? theme.accent : theme.text);
    tag(scene, s.light, `a[1].length ${s.length}${s.length === 2 ? " === 2" : ""}`, s.length === 2 ? theme.accent : theme.muted);
  }
  if (step) {
    ring(scene, step.corner, theme.accent, 2.5, 2.2);
    if (beat.kind === "near" || (beat.kind === "check" && !beat.detail)) {
      for (const f of step.farSides) tag(scene, f, "farSide", theme.muted, 1);
    }
    if (beat.kind === "check") {
      const c = beat.detail ? step.checks[beat.j] : step.checks.at(-1);
      if (c) {
        ring(scene, c.a, c.notCorner && c.inSide2 ? theme.accent : theme.text);
        tag(scene, c.a, !c.notCorner ? "a == corner" : c.inSide2 ? "in connectionsSide2 ✓" : "not in connectionsSide2", c.notCorner && c.inSide2 ? theme.accent : theme.muted);
      }
    }
    if (beat.kind === "next" && step.next !== -1) tag(scene, step.next, `nextCorner ${step.next}`, theme.accent);
  }
  if (done) ring(scene, m.answer, theme.accent, 2.5, 2.4);

  const rows = drawSidePanel(scene, "connections: Map<number, number[]>");
  if (beat.kind === "read") readRows(scene, rows, beat);
  else if (beat.kind !== "intro") {
    rows.line(`squareSide = √${fmt(scene.wires.adj.size)} = ${m.squareSide}`, theme.text, 11);
    rows.line(`steps = (squareSide-1)/2 = ${m.steps}`, theme.text, 11);
    if (beat.kind !== "size") {
      const scanned = beat.kind === "scan" ? count(beat, frac, "scan") : m.cornerScan.length;
      rows.line(`firstCorner = ${beat.kind === "scan" && scanned < m.cornerScan.length ? "…" : m.firstCorner}`, theme.accent, 11, true);
      rows.line(`(${scanned} ${scanned === 1 ? "entry" : "entries"} checked for length 2)`, theme.muted, 10);
    }
    if (step) {
      rows.gap();
      rows.line(`i = ${stepI}: step(${step.corner}, ${list(step.farSides)})`, theme.text, 12, true);
      rows.line(`farSides ${list(step.farSides)}`, theme.muted, 11);
      if (beat.kind !== "near" || frac > 0.5) rows.line(`nearSides ${list(step.nearSides)}`, theme.accent, 11);
      if (beat.kind !== "near" && step.nearSides.length === 2) {
        rows.line(`connectionsSide1 ${list(step.side1)}`, theme.text, 11);
        rows.line(`connectionsSide2 ${list(step.side2)}`, theme.text, 11);
        const upTo = beat.kind === "check" && beat.detail ? beat.j + 1 : step.checks.length;
        for (const c of step.checks.slice(0, upTo)) rows.line(`  a=${c.a}: ${!c.notCorner ? "a==corner" : c.inSide2 ? "includes ✓" : "includes ✗"}`, c.notCorner && c.inSide2 ? theme.accent : theme.muted, 10);
      }
      if (beat.kind === "next") rows.line(`nextCorner = [${step.next}, ${list(step.nearSides)}]`, theme.accent, 11, true);
    }
    if (done) {
      rows.gap();
      rows.line(`nextCorner[0] = ${m.answer}`, theme.accent, 12, true);
    }
  }
  drawHud(scene, [`${scene.wires.adj.size} LIGHTS`, `${m.steps} STEPS`, stepI >= 0 && !done ? `STEP ${stepI + 1}` : done ? "DONE" : "CORNER"]);
  drawAnswer(scene, t, `nextCorner[0] = ${m.answer}`);
  scene.status(done ? `Answer: ${m.answer}` : step ? `i ${stepI} · corner ${step.corner}` : `reading · ${fmt(lines)} lines`);
}

function traceWalk(scene: Scene, t: number, m: WalkModel): Trace {
  const code = CODE["1:arnau"];
  const { beat, frac } = beatAt(scene.schedule, t);
  if (beat.kind === "answer") return { line: code.end, vars: { "nextCorner[0]": m.answer } };
  if (beat.kind === "intro") return { line: code.read, vars: {} };
  if (beat.kind === "read") {
    const l = scene.wires.lines[Math.max(0, count(beat, frac, "lines") - 1)]!;
    return { line: frac < 0.5 ? code.read : code.push, vars: { mainLight: l.head, lightConnections: list([l.head, ...l.to]) } };
  }
  if (beat.kind === "size") return { line: frac < 0.5 ? code.size : code.steps, vars: { squareSide: m.squareSide, steps: m.steps } };
  if (beat.kind === "scan") {
    const s = m.cornerScan[Math.max(0, count(beat, frac, "scan") - 1)]!;
    return { line: code.corner, vars: { "a[0]": s.light, "a[1].length": s.length } };
  }
  const step = m.walk[beat.i]!;
  const base = { i: beat.i, corner: step.corner, farSides: list(step.farSides) };
  if (beat.kind === "near") return { line: frac < 0.6 ? code.loop : code.near, vars: { ...base, nearSides: frac < 0.6 ? "" : list(step.nearSides) } };
  if (beat.kind === "check") {
    if (step.nearSides.length !== 2) return { line: code.two, vars: { ...base, "nearSides.length": step.nearSides.length } };
    const c = beat.detail ? step.checks[beat.j] : step.checks.at(-1);
    return { line: code.find, vars: { corner: step.corner, a: c?.a ?? "", "a!=corner": String(c?.notCorner ?? ""), "connectionsSide2.includes(a)": String(c?.inSide2 ?? "—") } };
  }
  return { line: code.ret, vars: { nextCorner: step.next, nearSides: list(step.nearSides) } };
}

// --- day6-2-aleix.ts: build, find, then by hand -----------------------------------------------

const HAND_LINES = 7;

function drawBuild(scene: Scene, t: number, m: BuildModel) {
  const { theme, ctx } = scene;
  const { beat, frac } = beatAt(scene.schedule, t);
  const lines = count(beat, frac, "lines");
  const placed = count(beat, frac, "placed");
  const placedSet = new Set<number>();
  for (let k = 0; k < placed; k++) placedSet.add(m.placements[k]!.light);
  const cornersShown = beat.kind === "corners" ? new Set(m.corners.slice(0, Math.ceil(frac * m.corners.length))) : new Set<number>();
  const g = geo(scene);
  drawDots(scene);
  // Before the grid is built, the lights sit where they will go, as ghosts.
  const built = beat.from.placed > 0 || beat.kind === "place" || beat.kind === "row" || beat.kind === "find" || beat.kind === "print" || beat.kind === "hand" || beat.kind === "answer";
  drawGrid(
    scene,
    lines,
    (a, b) => !built || (placedSet.has(a) && placedSet.has(b)),
    (id) => (cornersShown.has(id) ? "accent" : !built ? "plain" : placedSet.has(id) ? "plain" : "ghost"),
  );
  // His grid's axes: i down, j across.
  if (built && g.cell >= 9) {
    ctx.font = `9px ${theme.font}`;
    ctx.fillStyle = theme.muted;
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    for (let j = 0; j < m.boxSide; j += 5) ctx.fillText(`j${j}`, g.at([j, 0])[0], g.oy - 2);
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    for (let i = 0; i < m.boxSide; i += 5) ctx.fillText(`i${i}`, g.ox - 3, g.at([0, i])[1]);
  }
  if (beat.kind === "corners") {
    const first = m.corners[0];
    if (first !== undefined && frac > 0.5) {
      ring(scene, first, theme.accent);
      tag(scene, first, `startingEdge[0] = ${first}`, theme.accent);
    }
  }
  if (beat.kind === "place" || beat.kind === "row") {
    const p = m.placements[Math.max(0, placed - 1)]!;
    ring(scene, p.light, theme.accent);
    if (beat.detail) {
      tag(scene, p.light, `grid[${p.i}][${p.j}] = ${p.light}`, theme.accent);
      for (const tr of p.tried) {
        if (tr.light === p.light) continue;
        tag(scene, tr.light, tr.placed ? "placed" : `size ${tr.size}`, theme.muted, 1);
      }
    }
  }
  const findI = beat.kind === "find" ? beat.i : -1;
  if (findI >= 0) {
    const f = m.finds[findI]!;
    const scanned = count(beat, frac, "scanned");
    // The row-major scan so far.
    const rowsDone = Math.floor(scanned / m.boxSide);
    ctx.fillStyle = theme.accent;
    ctx.globalAlpha = 0.08;
    if (rowsDone > 0) ctx.fillRect(g.ox, g.oy, m.boxSide * g.cell, rowsDone * g.cell);
    ctx.fillRect(g.ox, g.oy + rowsDone * g.cell, (scanned % m.boxSide) * g.cell, g.cell);
    ctx.globalAlpha = 1;
    if (f.pos && scanned >= f.scanned) {
      const id = f.id;
      ring(scene, id, theme.accent, 2.5, 2.2);
      tag(scene, id, `position${f.id} = ${pt(f.pos)}`, theme.accent);
    }
  }
  const showPositions = beat.kind === "print" || beat.kind === "hand" || beat.kind === "answer" || beat.kind === "find";
  if (showPositions) {
    const upto = beat.kind === "find" ? beat.i : m.finds.length;
    for (const f of m.finds.slice(0, upto)) if (f.pos) tag(scene, f.id, `${f.id}: ${pt(f.pos)}`, theme.text);
  }

  const rows = drawSidePanel(scene, "lights: Map · grid: number[][]");
  if (beat.kind === "read") readRows(scene, rows, beat);
  else if (beat.kind !== "intro") {
    rows.line(`boxSide = √${fmt(scene.wires.adj.size)} = ${m.boxSide}`, theme.text, 11);
    rows.line(`size === 2: ${list(m.corners, 4)} → startingEdge ${m.corners[0]}`, theme.text, 10);
    if (built) rows.line(`placed: ${fmt(placed)} / ${fmt(m.boxSide * m.boxSide)}`, theme.accent, 12, true);
    if (beat.kind === "place" && beat.detail) {
      const p = m.placements[Math.max(0, placed - 1)]!;
      rows.gap();
      rows.line(p.from === undefined ? `grid[${p.i}][${p.j}] = ${p.light} (startingEdge)` : `neighbours of grid[${p.i}][${p.j - 1}] = ${p.from}:`, theme.text, 11);
      for (const tr of p.tried) rows.line(`  ${tr.light}: ${tr.placed ? "placed" : tr.size >= 4 ? "size 4" : "unplaced, size < 4 ✓"}`, tr.light === p.light ? theme.accent : theme.muted, 10);
    }
    if (beat.kind === "row") rows.line(`row i = ${beat.i}: the one unplaced neighbour of grid[i - 1][j]`, theme.muted, 10);
    const fShown = findI >= 0 ? findI + 1 : beat.kind === "print" || beat.kind === "hand" || beat.kind === "answer" ? m.finds.length : 0;
    if (fShown > 0) {
      rows.gap();
      m.finds.slice(0, fShown).forEach((f, k) => {
        const scanning = k === findI && count(beat, frac, "scanned") < f.scanned;
        rows.line(`position${f.id} = ${scanning ? "…" : f.pos ? pt(f.pos) : "throws"}`, k === findI ? theme.accent : theme.text, 11, k === findI);
      });
    }
    if (beat.kind === "hand" || beat.kind === "answer") {
      rows.gap(8);
      rows.line("By hand (his notebook):", theme.muted, 10);
      const notes = beat.kind === "hand" ? beat.to.notes : HAND_LINES;
      for (const [k, text] of handLines(m).entries()) if (k < notes) rows.line(text, k === notes - 1 && beat.kind === "hand" ? theme.accent : theme.text, 11, k === HAND_LINES - 1);
    }
  }
  const D2 = m.hand?.D2;
  drawHud(scene, [`${scene.wires.adj.size} LIGHTS`, `boxSide ${m.boxSide}`, findI >= 0 ? `findPosition(grid, ${m.finds[findI]!.id})` : built ? `PLACED ${fmt(placed)}` : "READING"]);
  const thrown = !m.hand && m.finds.some((f) => !f.pos);
  drawAnswer(scene, t, thrown ? "Error: Number not found!" : D2 ? `by hand: ${num(D2[0])},${num(D2[1])}` : "—");
  scene.status(t >= scene.schedule.answerAt ? (D2 ? `Printed 4 positions · by hand: ${num(D2[0])},${num(D2[1])}` : "Error: Number not found!") : built ? `placed ${fmt(placed)}` : `reading · ${fmt(lines)} lines`);
}

/** His notebook, applied to the positions printed. */
function handLines(m: BuildModel): string[] {
  const h = m.hand!;
  const c = (p: Point) => `${num(p[0])},${num(p[1])}`;
  return [
    `A=[${c(h.A)}]  B=[${c(h.B)}]`,
    `C=[${c(h.C)}]  D=[${c(h.D)}]`,
    `A'=(${c(h.A2)})  B'=(${c(h.B2)})`,
    "k = (B'−A') / (B−A)",
    `  = (${h.k[0][0]}/${h.k[0][1]}, ${h.k[1][0]}/${h.k[1][1]})`,
    "D' = A' − (A−D)·k",
    `D' = (${c(h.D2)})`,
  ];
}

function traceBuild(scene: Scene, t: number, m: BuildModel): Trace {
  const code = CODE["2:"];
  const { beat, frac } = beatAt(scene.schedule, t);
  if (beat.kind === "intro") return { line: code.read, vars: {} };
  if (beat.kind === "read") {
    const l = scene.wires.lines[Math.max(0, count(beat, frac, "lines") - 1)]!;
    return { line: frac < 0.5 ? code.read : code.back, vars: { current: l.head, connections: list(l.to) } };
  }
  if (beat.kind === "corners") return { line: frac < 0.3 ? code.side : code.corners, vars: { boxSide: m.boxSide, startingEdge: String(m.corners[0]) } };
  if (beat.kind === "place" || beat.kind === "row") {
    const p = m.placements[Math.max(0, count(beat, frac, "placed") - 1)]!;
    if (p.from === undefined) return { line: p.j === 0 ? code.first : code.second, vars: { i: p.i, j: p.j, light: p.light } };
    if (p.i === 0) return { line: beat.detail && frac < 0.5 ? code.border : code.placeNext, vars: { i: 0, j: p.j, "grid[i][j - 1]": p.from, next: p.light } };
    return { line: frac < 0.5 ? code.below : code.placeBelow, vars: { i: p.i, j: p.j, "grid[i - 1][j]": p.from, below: p.light } };
  }
  if (beat.kind === "find") {
    const f = m.finds[beat.i]!;
    const scanned = count(beat, frac, "scanned");
    const at = Math.max(0, scanned - 1);
    const i = Math.floor(at / m.boxSide);
    const j = at % m.boxSide;
    if (!f.pos && scanned >= f.scanned) return { line: code.thrown, vars: { findNumber: f.id } };
    return { line: frac < 0.15 ? code.find[beat.i]! : code.match, vars: { findNumber: f.id, i, j } };
  }
  const vars: Record<string, string> = {};
  m.finds.forEach((f) => (vars[`position${f.id}`] = pt(f.pos)));
  if (beat.kind === "print") return { line: code.print, vars };
  return { line: code.hand, vars };
}

// --- day6-2-arnau.ts: the diamond ---------------------------------------------------------------

function drawDiamond(scene: Scene, t: number, m: DiamondModel) {
  const { theme } = scene;
  const { beat, frac } = beatAt(scene.schedule, t);
  const lines = count(beat, frac, "lines");
  const visits = count(beat, frac, "visits");
  const done = t >= scene.schedule.answerAt;
  const searching = beat.kind !== "intro" && beat.kind !== "read";
  const visitedLayer = new Map<number, number>();
  const pending = new Map<number, Point>();
  for (let v = 0; v < visits; v++) {
    const vis = m.visits[v]!;
    visitedLayer.set(vis.light, vis.layer);
    pending.delete(vis.light);
    for (const u of vis.updates) pending.set(u.newLight, u.after);
  }
  if (searching && visits === 0) pending.set(SHAPE.target, [0, 0]);
  const g = geo(scene);
  drawCoordAxes(scene);
  drawGrid(
    scene,
    lines,
    () => true,
    (id) => {
      const layer = visitedLayer.get(id);
      if (layer !== undefined) return layer % 2 === 0 ? "accent" : "solid";
      if (pending.has(id)) return "pale";
      return searching ? "plain" : "plain";
    },
  );
  // The pairs on the lights waiting in toComputeLights, on big cells.
  if (g.cell >= 22) {
    for (const [id, p] of pending) tag(scene, id, `[${p[0]},${p[1]}]`, theme.accent, 1);
  }
  // Anchor lights.
  for (const [id, x, y] of SHAPE.anchors) if (scene.pos.has(id)) tag(scene, id, `${id} → (${x},${y})`, visitedLayer.has(id) ? theme.accent : theme.muted);
  if (scene.pos.has(SHAPE.target)) tag(scene, SHAPE.target, "2026 · [0,0]", theme.accent, 1);

  // The father being expanded.
  const current = beat.kind === "visit" || beat.kind === "hit" ? m.visits[beat.i] : beat.kind === "layer" && visits > 0 ? m.visits[visits - 1] : undefined;
  const layerNow = (current ?? (visits > 0 ? m.visits[visits - 1] : undefined))?.layer ?? 0;
  if (current && !done) {
    ring(scene, current.light, theme.text);
    if (beat.kind === "visit") for (const u of current.updates) tag(scene, u.newLight, `${u.before ? `[${u.before.join(",")}]→` : ""}[${u.after.join(",")}]`, theme.accent, 1);
  }

  // Candidates: every reference hit so far.
  const hits = m.visits.slice(0, beat.kind === "hit" ? beat.i + 1 : visits).filter((v) => v.hit);
  const lastHit = beat.kind === "hit" ? m.visits[beat.i]!.hit : undefined;
  const finalSet = new Set((hits.at(-1)?.hit?.after ?? []).map((p) => `${p[0]},${p[1]}`));
  for (const v of hits) {
    const h = v.hit!;
    const isLast = h === lastHit;
    h.candidates.forEach((c, k) => {
      const shown = !isLast || frac * 8 > k;
      if (!shown) return;
      const alive = finalSet.has(`${c[0]},${c[1]}`) && (!isLast || frac > 0.75);
      const keptHere = h.kept[k];
      drawCross(scene, c, alive ? theme.accent : theme.muted, alive ? 1 : isLast && keptHere ? 0.8 : 0.35, alive ? 6 : 4);
      if (isLast && g.cell >= 6) {
        const [x, y] = g.at(c);
        drawLabel(scene, `(${c[0]},${c[1]})`, x + 6, y - 8, "left", alive ? theme.accent : theme.muted, 9);
      }
    });
  }
  if (done && m.answer) drawCross(scene, m.answer, theme.accent, 1, 9);

  const rows = drawSidePanel(scene, "connections · computedLights · finalCandidates");
  if (beat.kind === "read") readRows(scene, rows, beat);
  else if (searching) {
    rows.line(`auxiliarCenter = 2026`, theme.text, 11);
    rows.line(`cordenatecompresor = ${m.cordenatecompresor}`, theme.muted, 10);
    rows.line(`layer ${layerNow} · computed ${fmt(visits)}`, theme.text, 12, true);
    rows.line(`toComputeLights.size ${fmt(pending.size)}`, theme.muted, 10);
    if (current && beat.kind === "visit") {
      rows.gap();
      rows.line(`fatherLight ${current.light} at [${current.pos.join(",")}]`, theme.text, 11, true);
      for (const u of current.updates) {
        const how = u.rule === "new" ? "new: [f0+1, f1]" : u.rule === "edge" ? "c0-2 === f0: [c0-1, c1+1]" : u.rule === "vertex" ? "c0 > f0: [c0-1, f1+1]" : "kept";
        rows.line(`  ${u.newLight}: ${how} → [${u.after.join(",")}]`, theme.accent, 10);
      }
    }
    if (lastHit) {
      rows.gap();
      rows.line(`reference ${lastHit.id} → (${lastHit.reference.join(",")}), displacement [${lastHit.displacement.join(",")}]`, theme.accent, 11, true);
      const first = hits.length === 1;
      rows.line(first ? "first one: all 8 go in" : "only duplicates stay", theme.muted, 10);
    }
    const shownSet = beat.kind === "hit" && frac < 0.75 && hits.length > 1 ? (hits.at(-2)?.hit?.after ?? []) : (hits.at(-1)?.hit?.after ?? []);
    if (hits.length > 0) {
      rows.gap();
      rows.line(`finalCandidates (${shownSet.length})`, theme.text, 11, true);
      for (const p of shownSet.slice(0, 8)) rows.line(`  (${p[0]},${p[1]}) · ${p[0] * m.cordenatecompresor + p[1]}`, shownSet.length === 1 ? theme.accent : theme.text, 10);
    }
    if (m.stuck && done) {
      rows.gap();
      rows.line(`never stops: ${m.stuck}`, theme.accent, 10, true);
    }
  }
  drawHud(scene, [`${scene.wires.adj.size} LIGHTS`, "PLANE ON PART 2'S COORDINATES", searching ? `LAYER ${layerNow}` : "READING"]);
  drawAnswer(scene, t, m.answer ? `x,y = ${m.answer[0]} ${m.answer[1]}` : "never stops");
  scene.status(done ? (m.answer ? `Answer: ${m.answer[0]} ${m.answer[1]}` : "The loop never ends") : searching ? `layer ${layerNow} · ${fmt(visits)} computed · finalCandidates ${finalSet.size}` : `reading · ${fmt(lines)} lines`);
}

function drawCross(scene: Scene, p: Point, color: string, alpha: number, size: number) {
  const { ctx } = scene;
  const [x, y] = geo(scene).at(p);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x - size, y - size);
  ctx.lineTo(x + size, y + size);
  ctx.moveTo(x + size, y - size);
  ctx.lineTo(x - size, y + size);
  ctx.stroke();
  ctx.restore();
}

/** Coordinates every 10 along the plane's edges, for part 2's plane. */
function drawCoordAxes(scene: Scene) {
  const { ctx, theme, bounds } = scene;
  const g = geo(scene);
  drawDots(scene);
  ctx.font = `9px ${theme.font}`;
  ctx.fillStyle = theme.muted;
  ctx.textAlign = "center";
  ctx.textBaseline = "bottom";
  for (let x = Math.ceil(bounds.x0 / 10) * 10; x <= bounds.x1; x += 10) ctx.fillText(`x${x}`, g.at([x, bounds.y0])[0], g.oy - 1);
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  for (let y = Math.ceil(bounds.y0 / 10) * 10; y <= bounds.y1; y += 10) ctx.fillText(`y${y}`, g.ox - 2, g.at([bounds.x0, y])[1]);
}

function traceDiamond(scene: Scene, t: number, m: DiamondModel): Trace {
  const code = CODE["2:arnau"];
  const { beat, frac } = beatAt(scene.schedule, t);
  if (beat.kind === "intro") return { line: code.read, vars: {} };
  if (beat.kind === "read") {
    const l = scene.wires.lines[Math.max(0, count(beat, frac, "lines") - 1)]!;
    return { line: frac < 0.5 ? code.read : code.push, vars: { mainLight: l.head, lightConnections: list([l.head, ...l.to]) } };
  }
  if (beat.kind === "init") return { line: frac < 0.5 ? code.init : code.loop, vars: { auxiliarCenter: SHAPE.target, cordenatecompresor: m.cordenatecompresor } };
  if (beat.kind === "answer") return { line: code.end, vars: { x: m.answer?.[0] ?? "", y: m.answer?.[1] ?? "" } };
  if (beat.kind === "decode") return { line: code.decode, vars: { "finalCandidates.size": 1, x: m.answer?.[0] ?? "" } };
  const visits = count(beat, frac, "visits");
  const v = beat.kind === "visit" || beat.kind === "hit" ? m.visits[beat.i]! : m.visits[Math.max(0, visits - 1)]!;
  const base = { "fatherLight[0]": v.light, fatherLightPos: `[${v.pos.join(",")}]` };
  if (beat.kind === "hit") {
    const h = v.hit!;
    const line = frac < 0.25 ? code.hit : frac < 0.55 ? code.candidates : h.kept.every(Boolean) && h.after.length === 8 ? code.first : code.keep;
    return { line, vars: { ...base, reference: `[${h.reference.join(",")}]`, displacement: `[${h.displacement.join(",")}]`, "finalCandidates.size": h.after.length } };
  }
  if (beat.kind === "visit") {
    if (frac < 0.2 && m.layerStarts.includes(beat.i)) return { line: code.layer, vars: { "computingLights.length": (m.layerStarts[m.layerStarts.indexOf(beat.i) + 1] ?? beat.i) - beat.i } };
    const u = v.updates[Math.min(v.updates.length - 1, Math.floor(frac * (v.updates.length + 1)))];
    if (!u) return { line: code.computed, vars: base };
    return { line: code.rule[u.rule], vars: { ...base, newLight: u.newLight, computedLightPos: u.before ? `[${u.before.join(",")}]` : "undefined" } };
  }
  return { line: frac < 0.1 ? code.layer : code.filter, vars: base };
}

// --- day6-1-reference.ts: straight along the border, then straight in ------------------------------

/** A polyline through lights. */
function drawPath(scene: Scene, ids: readonly number[], color: string, width: number, dash: number[] = []) {
  const { ctx } = scene;
  const g = geo(scene);
  const pts = ids.map((id) => scene.pos.get(id)).filter((p): p is Point => p !== undefined);
  if (pts.length < 2) return;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.setLineDash(dash);
  ctx.beginPath();
  pts.forEach((p, k) => {
    const [x, y] = g.at(p);
    if (k === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.stroke();
  ctx.restore();
}

function drawStraight(scene: Scene, t: number, m: StraightModel) {
  const { theme } = scene;
  const { beat, frac } = beatAt(scene.schedule, t);
  const lines = count(beat, frac, "lines");
  const done = t >= scene.schedule.answerAt;
  const { lights, step } = lPath(m);
  const shown = done ? lights.length : beat.to.path > 0 ? beat.from.path + (frac > 0.6 || !beat.detail ? beat.to.path - beat.from.path : 0) : 0;
  const onPath = new Set(lights.slice(0, shown));
  drawDots(scene);
  drawGrid(scene, lines, () => true, (id) => (onPath.has(id) ? "accent" : "plain"));
  drawPath(scene, lights.slice(0, shown), theme.accent, 2.5);
  const borderMiddle = m.border.path.at(-1)!;
  if (shown >= 1) tag(scene, m.corner, `corner ${m.corner}`, theme.accent);
  if (shown > m.border.path.length - 1 && !done) tag(scene, borderMiddle, `borderMiddle ${borderMiddle}`, theme.accent, 1);
  if (beat.kind === "ahead") {
    const s = step[beat.i]!;
    ring(scene, s.cur, theme.text);
    if (beat.detail) {
      const upTo = Math.min(s.tries.length, Math.floor(frac * (s.tries.length + 0.6)) + 1);
      for (const tr of s.tries.slice(0, upTo)) {
        if (tr.closesWith !== undefined) {
          drawPath(scene, [s.prev, s.cur, tr.light, tr.closesWith, s.prev], theme.muted, 1.5, [3, 3]);
          tag(scene, tr.light, "closes a square", theme.muted, 1);
        } else tag(scene, tr.light, "straight ahead", theme.accent, 1);
      }
    }
  }
  if (beat.kind === "turn") {
    for (const tr of m.inwardsTries) tag(scene, tr.light, `degree ${tr.degree}${tr.degree === 4 ? " = SLOTS" : ""}`, tr.degree === 4 ? theme.accent : theme.muted, 1);
  }
  if (done) ring(scene, m.answer, theme.accent, 2.5, 2.4);

  const rows = drawSidePanel(scene, "wiring: idAt · degree · neighbors[4 per light]");
  if (beat.kind === "read") readRows(scene, rows, beat);
  else if (beat.kind !== "intro") {
    rows.line(`half = (√${fmt(scene.wires.adj.size)} - 1) / 2 = ${m.half}`, theme.text, 11);
    if (beat.kind !== "size") rows.line(`corner = degree.indexOf(2) → ${m.corner}`, theme.accent, 11, true);
    if (shown > 1) {
      rows.gap();
      const alongBorder = Math.min(shown, m.border.path.length);
      rows.line(`along the border: ${alongBorder - 1} / ${m.half}`, theme.text, 11);
      if (shown > m.border.path.length) rows.line(`inwards: ${shown - m.border.path.length} / ${m.half}`, theme.text, 11);
    }
    if (beat.kind === "ahead") {
      const s = step[beat.i]!;
      rows.gap();
      rows.line(`straightAhead(prev ${s.prev}, cur ${s.cur})`, theme.text, 11, true);
      for (const tr of s.tries) rows.line(`  ${tr.light}: ${tr.closesWith !== undefined ? `square via ${tr.closesWith}` : "no square → next"}`, tr.closesWith === undefined ? theme.accent : theme.muted, 10);
    }
    if (beat.kind === "turn") {
      rows.gap();
      rows.line(`neighborWithDegree(${borderMiddle}, 4) → ${m.inwards}`, theme.accent, 11, true);
    }
    if (done) {
      rows.gap();
      rows.line(`idAt[…] = ${m.answer}`, theme.accent, 12, true);
    }
  }
  drawHud(scene, [`${scene.wires.adj.size} LIGHTS`, `half ${m.half}`, `${Math.max(0, shown - 1)} / ${2 * m.half} WIRES WALKED`]);
  drawAnswer(scene, t, `middle light = ${m.answer}`);
  scene.status(done ? `Answer: ${m.answer}` : shown > 0 ? `${Math.max(0, shown - 1)} of ${2 * m.half} wires walked` : `reading · ${fmt(lines)} lines`);
}

function traceStraight(scene: Scene, t: number, m: StraightModel): Trace {
  const code = CODE["1:reference"];
  const { beat, frac } = beatAt(scene.schedule, t);
  const { step } = lPath(m);
  if (beat.kind === "intro") return { line: code.read, vars: {} };
  if (beat.kind === "read") {
    const l = scene.wires.lines[Math.max(0, count(beat, frac, "lines") - 1)]!;
    return { line: frac < 0.5 ? code.read : code.connect, vars: { head: l.head, id: l.to.at(-1) ?? "" } };
  }
  if (beat.kind === "size") return { line: code.half, vars: { "wiring.count": scene.wires.adj.size, half: m.half } };
  if (beat.kind === "corner") return { line: code.corner, vars: { corner: m.corner } };
  if (beat.kind === "move") return { line: code.border, vars: { corner: m.corner, steps: m.half } };
  if (beat.kind === "turn") return { line: frac < 0.6 ? code.inwards : code.inner, vars: { borderMiddle: m.border.path.at(-1)!, inwards: m.inwards } };
  if (beat.kind === "ahead") {
    const s = step[beat.i]!;
    const base = { prev: s.prev, cur: s.cur };
    if (!beat.detail || frac > 0.8) return { line: code.step, vars: { ...base, next: s.next } };
    const tr = s.tries[Math.min(s.tries.length - 1, Math.floor(frac * (s.tries.length + 0.6)))]!;
    return tr.closesWith !== undefined ? { line: code.closes, vars: { ...base, light: tr.light, corner: tr.closesWith } } : { line: code.ahead, vars: { ...base, light: tr.light } };
  }
  return { line: code.end, vars: { answer: m.answer } };
}

// --- day6-2-reference.ts: the border lap, straight rays and the symmetry -----------------------------

function drawFrame(scene: Scene, t: number, m: FrameModel) {
  const { theme, ctx } = scene;
  const { beat, frac } = beatAt(scene.schedule, t);
  const lines = count(beat, frac, "lines");
  const lapped = count(beat, frac, "lapped");
  const done = t >= scene.schedule.answerAt;
  const lapSet = new Set(m.lap.slice(0, lapped));
  const raysDone = beat.kind === "ray" ? beat.i : beat.kind === "symmetry" ? Math.min(3, m.rays.length) : beat.kind === "target" || done ? m.rays.length : 0;
  const rayLights = new Set<number>();
  for (const r of m.rays.slice(0, raysDone)) for (const id of r.path) rayLights.add(id);
  const g = geo(scene);
  drawDots(scene);
  drawGrid(scene, lines, () => true, (id) => (rayLights.has(id) ? "accent" : lapSet.has(id) ? "solid" : "plain"));
  // Its own frame: x along the first side, y down the second.
  if (lapped > 0 && g.cell >= 8) {
    ctx.font = `9px ${theme.font}`;
    ctx.fillStyle = theme.muted;
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    for (let x = 0; x < m.side; x += 5) ctx.fillText(`x${x}`, g.at([x, 0])[0], g.oy - 2);
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    for (let y = 0; y < m.side; y += 5) ctx.fillText(`y${y}`, g.ox - 3, g.at([0, y])[1]);
  }
  if (beat.kind === "lap" && lapped > 0) {
    const id = m.lap[lapped - 1]!;
    ring(scene, id, theme.accent);
    tag(scene, id, `borderPlaces = ${lapped - 1}`, theme.accent);
  }
  const drawRay = (r: (typeof m.rays)[number], upTo: number, active: boolean) => {
    drawPath(scene, r.path.slice(0, upTo), theme.accent, active ? 3 : 2);
    tag(scene, r.id, active && upTo < r.path.length ? `${r.id}` : `${r.id}: (${r.at[0]},${r.at[1]})`, theme.accent);
  };
  m.rays.slice(0, raysDone).forEach((r) => drawRay(r, r.path.length, false));
  if (beat.kind === "ray") {
    const r = m.rays[beat.i]!;
    const upTo = Math.max(1, Math.ceil(frac * 1.25 * r.path.length));
    drawRay(r, Math.min(r.path.length, upTo), true);
    if (upTo >= r.path.length) tag(scene, r.path.at(-1)!, r.steps === 0 ? "on the border" : `arrival, ${r.steps} steps`, theme.muted, 1);
  }

  const rows = drawSidePanel(scene, "wiring · borderPlaces · SYMMETRIES");
  if (beat.kind === "read") readRows(scene, rows, beat);
  else if (beat.kind !== "intro") {
    rows.line(`side = ${m.side}`, theme.text, 11);
    if (lapped > 0) rows.line(`borderPlaces: ${fmt(lapped)} / ${fmt(m.lap.length)}`, theme.text, 11);
    const shownRays = m.rays.slice(0, beat.kind === "ray" ? beat.i + (frac > 0.8 ? 1 : 0) : raysDone);
    if (shownRays.length) rows.gap();
    shownRays.forEach((r, k) => {
      const anchor = SHAPE.anchors[k];
      rows.line(`positionOf(${r.id}) = (${r.at[0]},${r.at[1]})${anchor ? `, at (${anchor[1]},${anchor[2]})` : ""}`, theme.text, 10);
    });
    const triesShown = beat.kind === "symmetry" ? beat.i + 1 : raysDone >= 3 && (beat.kind === "ray" ? beat.i >= 3 : true) && beat.kind !== "lap" && beat.kind !== "size" ? m.tries.length : 0;
    if (triesShown > 0) {
      rows.gap();
      rows.line("SYMMETRIES.find: offsets 1→2, 1→3", theme.muted, 10);
      m.tries.slice(0, triesShown).forEach((tr, k) => {
        const ok = tr.checks.every((c) => c.fits) && tr.checks.length === 2;
        const detail = tr.checks.map((c) => `${c.id}:(${c.mapped.join(",")})${c.fits ? "✓" : "✗"}`).join(" ");
        rows.line(`  [${tr.map.join(",")}] ${detail}`, ok ? theme.accent : theme.muted, 10, ok);
        void SYMMETRIES[k];
      });
    }
    if ((beat.kind === "target" || done) && m.answer) {
      rows.gap();
      rows.line(`plus(${SHAPE.anchors[0][1]},${SHAPE.anchors[0][2]}, apply(symmetry, offset)) = ${m.answer[0]},${m.answer[1]}`, theme.accent, 11, true);
    }
  }
  drawHud(scene, [`${scene.wires.adj.size} LIGHTS`, "THE REFERENCE'S OWN FRAME", beat.kind === "symmetry" ? `SYMMETRY ${beat.i + 1} / 8` : lapped > 0 ? `${m.lap.length} ON THE BORDER` : "READING"]);
  drawAnswer(scene, t, m.answer ? `${m.answer[0]},${m.answer[1]}` : "no symmetry fits");
  scene.status(done ? (m.answer ? `Answer: ${m.answer[0]},${m.answer[1]}` : "No rotation or reflection fits") : lapped > 0 ? `${fmt(lapped)} border lights numbered` : `reading · ${fmt(lines)} lines`);
}

function traceFrame(scene: Scene, t: number, m: FrameModel): Trace {
  const code = CODE["2:reference"];
  const { beat, frac } = beatAt(scene.schedule, t);
  if (beat.kind === "intro") return { line: code.read, vars: {} };
  if (beat.kind === "read") {
    const l = scene.wires.lines[Math.max(0, count(beat, frac, "lines") - 1)]!;
    return { line: frac < 0.5 ? code.read : code.connect, vars: { head: l.head, id: l.to.at(-1) ?? "" } };
  }
  if (beat.kind === "size") return { line: code.side, vars: { side: m.side } };
  if (beat.kind === "lap") {
    const place = Math.max(0, count(beat, frac, "lapped") - 1);
    return { line: frac < 0.5 ? code.lap : code.onBorder, vars: { cur: m.lap[place]!, place } };
  }
  if (beat.kind === "ray") {
    const r = m.rays[beat.i]!;
    const base = beat.i < 3 ? { line: code.anchors } : { line: code.target };
    if (frac < 0.12) return { ...base, vars: { id: r.id } };
    if (r.steps === 0) return { line: code.isBorder, vars: { light: r.id, "borderPlaces[light]": r.arrivalPlace } };
    if (frac < 0.8) return { line: code.ray, vars: { light: r.id, steps: Math.max(1, Math.min(r.steps, Math.floor((frac / 0.8) * r.steps))) } };
    return { line: code.arrival, vars: { steps: r.steps, arrival: `(${r.arrival[0]},${r.arrival[1]})`, placedAt: `(${r.at[0]},${r.at[1]})` } };
  }
  if (beat.kind === "symmetry") {
    const tr = m.tries[beat.i]!;
    const c = tr.checks[Math.min(tr.checks.length - 1, Math.floor(frac * tr.checks.length))]!;
    return { line: frac < 0.2 ? code.find : code.every, vars: { map: `[${tr.map.join(",")}]`, placedAt: c.id, mapped: `(${c.mapped.join(",")})`, wanted: `(${c.wanted.join(",")})` } };
  }
  if (beat.kind === "target") return { line: code.target, vars: { x: m.answer?.[0] ?? "", y: m.answer?.[1] ?? "" } };
  return { line: code.end, vars: { x: m.answer?.[0] ?? "", y: m.answer?.[1] ?? "" } };
}

// --- sound and chapters --------------------------------------------------------------------

function soundCues(scene: Scene): SoundCue[] {
  const { schedule, model } = scene;
  const cues: SoundCue[] = [];
  let pops = 0;
  for (const beat of schedule.beats) {
    switch (beat.kind) {
      case "read":
        if (beat.detail) cues.push({ at: beat.start, sound: "tick", gain: 0.25, pitch: scaleStep(beat.j % 5) });
        else cues.push({ at: beat.start, sound: "whoosh", gain: 0.25 });
        break;
      case "filter":
      case "check":
      case "scan":
        if (beat.detail) cues.push({ at: beat.start, sound: "tick", gain: 0.3, pitch: scaleStep(-1) });
        else cues.push({ at: beat.start, sound: "whoosh", gain: 0.2 });
        break;
      case "lap":
        cues.push({ at: beat.start, sound: "whoosh", gain: 0.2 });
        break;
      case "symmetry":
        cues.push({ at: beat.start, sound: "tick", gain: 0.3, pitch: scaleStep(beat.i % 5) });
        break;
      case "move":
      case "ahead":
      case "remove":
      case "place":
      case "row":
      case "visit":
      case "layer":
        if (pops++ < 300) cues.push({ at: beat.start, sound: "pop", gain: 0.18, pitch: scaleStep(pops % 5) });
        break;
      case "turn":
      case "corner":
      case "ray":
      case "target":
      case "next":
      case "find":
      case "hit":
      case "corners":
        cues.push({ at: beat.start + beat.dur * 0.5, sound: "coin", gain: 0.55, pitch: scaleStep(3 + (beat.i % 4)) });
        break;
      case "hand":
      case "print":
        cues.push({ at: beat.start, sound: "ding", gain: 0.35, pitch: scaleStep(beat.i % 5) });
        break;
      default:
        break;
    }
  }
  void model;
  cues.push({ at: schedule.answerAt, sound: "boom" });
  cues.push({ at: schedule.answerAt, sound: "jackpot", gain: 0.9 });
  return cues.sort((a, b) => a.at - b.at);
}

function chapters(schedule: Schedule): Chapter[] {
  return schedule.beats.filter((b) => b.chapter).map((b) => ({ label: b.chapter!, start: b.start }));
}

// --- entry point ---------------------------------------------------------------------------------

function inputLabel(text: string): string {
  const lights = new Set(text.match(/\d+/g) ?? []).size;
  const side = Math.round(Math.sqrt(lights));
  return `${side}×${side} lights`;
}

export default defineVisualization({
  options: [
    {
      id: "version",
      label: "Input",
      choices: [
        { value: "small", label: { 1: `Sample · ${inputLabel(sample1)}`, 2: `Sample · ${inputLabel(sample2)}` } },
        { value: "full", label: (input) => `${input.name} · ${inputLabel(input.text)}`, needsInput: true },
      ],
    },
  ],

  run({ canvas, ctx, width, height, input, part, variant, options, play, status, onResize, onThemeChange }) {
    const text = options.version === "full" ? input : part === 1 ? sample1 : sample2;
    const v = variant ?? "";
    const { wires, layout, model } = solve(text, part, v);
    if (layout.pos.size === 0) {
      status("These wires don't make a square grid");
      return;
    }
    // Where to draw: Arnau's part 2 on part 2's coordinates, everyone else on the untangled grid.
    let pos = layout.pos;
    let coords = false;
    if (model.kind === "diamond") {
      const anchored = anchoredLayout(layout);
      if (anchored) {
        pos = anchored;
        coords = true;
      }
    }
    const pts = [...pos.values()];
    if (model.kind === "diamond" && coords) for (const vis of model.visits) if (vis.hit) pts.push(...vis.hit.candidates);
    const bounds = {
      x0: Math.min(...pts.map((p) => p[0])),
      y0: Math.min(...pts.map((p) => p[1])),
      x1: Math.max(...pts.map((p) => p[0])),
      y1: Math.max(...pts.map((p) => p[1])),
    };
    const wireList: Scene["wireList"] = [];
    wires.lines.forEach((l, line) => l.to.forEach((b) => wireList.push({ a: l.head, b, line })));
    const schedule =
      model.kind === "peel"
        ? schedulePeel(wires, model)
        : model.kind === "walk"
          ? scheduleWalk(wires, model)
          : model.kind === "build"
            ? scheduleBuild(wires, model)
            : model.kind === "diamond"
              ? scheduleDiamond(wires, model)
              : model.kind === "straight"
                ? scheduleStraight(wires, model)
                : scheduleFrame(wires, model);
    const scene: Scene = {
      ctx,
      theme: readTheme(canvas),
      width,
      height,
      part,
      variant: v,
      wires,
      wireList,
      pos,
      bounds,
      coords,
      model,
      schedule,
      status,
      ...frameOf(width, height),
    };
    onResize((s) => Object.assign(scene, { width: s.width, height: s.height }, frameOf(s.width, s.height)));
    onThemeChange(() => (scene.theme = readTheme(canvas)));
    const peelIdx = model.kind === "peel" ? peelIndex(model) : undefined;
    const draw = (t: number) => {
      ctx.clearRect(0, 0, scene.width, scene.height);
      if (model.kind === "peel") drawPeel(scene, t, model, peelIdx!);
      else if (model.kind === "walk") drawWalk(scene, t, model);
      else if (model.kind === "build") drawBuild(scene, t, model);
      else if (model.kind === "diamond") drawDiamond(scene, t, model);
      else if (model.kind === "straight") drawStraight(scene, t, model);
      else drawFrame(scene, t, model);
    };
    const trace = (t: number): Trace => {
      switch (model.kind) {
        case "peel":
          return tracePeel(scene, t, model);
        case "walk":
          return traceWalk(scene, t, model);
        case "build":
          return traceBuild(scene, t, model);
        case "diamond":
          return traceDiamond(scene, t, model);
        case "straight":
          return traceStraight(scene, t, model);
        case "frame":
          return traceFrame(scene, t, model);
      }
    };
    play({ duration: schedule.duration, draw, autoSpeed: autoSpeedOf(schedule), chapters: chapters(schedule), trace, cues: soundCues(scene) });
  },
});
