/**
 * Day 10, replayed as each file runs it.
 *
 * The canvas shows one region at a time, drawn as the input draws it: walls,
 * robots (`@`) and shelters (`S`), with a strip of every region and its count
 * above it.
 *
 * Part 1:
 * - Arnau's `splitColumns` finds the all-`#` columns that cut the region into
 *   mazes, then `solveMaze` floods each maze from its shelter, level by level
 *   (`step++`), writing `step` into each cell it reaches and checking every
 *   candidate's neighbours up, right, down, left. It stops after the level
 *   that reaches the robot, so the cells farther away stay blank. Each maze's
 *   `step` adds to the region's sum, and `mult` multiplies the sums.
 * - The reference first floods each area from its robot with a stack
 *   (`areas`), then runs a full BFS from the robot (`distancesFrom`) over the
 *   whole area, reads the distance at the shelter into `costs` and hands it to
 *   `cheapestAssignment`, which, with one robot and one shelter, returns that
 *   distance. The regions' totals are multiplied at the end, as a `bigint`.
 *
 * Part 2:
 * - Arnau's `evaluateMaze` floods every maze of every region from its shelter
 *   to the end first; then each region's A* dequeues candidates (the robots'
 *   positions), lowest `cost` first, and tries `dir` 0 to 3 (left, up, right,
 *   down). The first candidates show each `dir` and what `addState` does with
 *   it; the rest are swept, with the cells shaded by how many dequeued
 *   candidates had a robot there and a chart of the dequeued costs: with only
 *   the farthest robot's distance as `evaluation`, thousands of candidates
 *   tie below the answer, and each costs `JSON.stringify` keys.
 * - The reference builds a `Machine` per area (its states numbered in BFS
 *   order), a backward BFS per machine (`singleBounds`) and per pair
 *   (`pairBounds`), and an A* over buckets of `f = steps + bound`: the pair
 *   bounds keep it to a few dozen pops.
 *
 * On the sample every BFS level, and the first states of each search, get
 * their own beat; on a random input each maze is swept in one go. Drawn from
 * the timeline position alone. Blueprint style.
 *
 * Sounds: a pop per level, a tick per state looked at, a coin per maze or
 * region solved, a whoosh on a sweep, and a bass drop and a jackpot on the answer.
 */
import type { Part } from "../../domain/day";
import { scaleStep, type SoundCue } from "../../domain/sound";
import { defineVisualization, type Chapter, type Trace } from "../../domain/visualization";
import {
  ARNAU_DIR_NAMES,
  GOAL,
  NOT_TRIED,
  PUSHED,
  QUEUED,
  REJECTED,
  REFERENCE_DIR_NAMES,
  SKIP_BEST,
  referenceBound,
  solve,
  type Arnau1Model,
  type Arnau2Model,
  type Arnau2Region,
  type ArnauSearch,
  type Day10Model,
  type Reference1Model,
  type Reference2Model,
  type Reference2Region,
  type Region,
} from "./model";
import sample from "./sample.txt?raw";

const PAD = 16;
const HUD_Y = 20;
const TOP = 40;

const INTRO = 0.8;
const OUTRO = 2.6;
/** Real seconds the run takes to slow down by a factor of e before the answer. */
const BRAKE = 1 / Math.log(256);

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const ease = (p: number) => (p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2);
const fmt = (n: number | bigint) => n.toLocaleString("en-US");
const list = (xs: readonly (number | string)[], max = 6) => `[${xs.slice(0, max).join(",")}${xs.length > max ? `,…+${xs.length - max}` : ""}]`;

// --- the code lines the trace points at ------------------------------------------------------------

/** The lines of each file the trace highlights, each found exactly once in it. By `part:variant`. */
export const CODE = {
  "1:arnau": {
    trim: "const file = String(await Bun.file(path).text()).trim();",
    split: 'const input = file.split("\\n\\n");',
    maps: "const maps=input.map(laverinths=>splitColumns(laverinths));",
    sepFind: 'if(!laverinthLines.find(line=>line[i]!=="#")){',
    sepPush: "separations.push(i);",
    slice: "s=>s.slice(separations[i-1],separations[i]+1)",
    start: "const candidates:[number,number][] = [[laverinth.length-2,laverinth[0].length-2]];",
    while: "while(laverinth[exit[0]][exit[1]] === -2){",
    step: "step++;",
    shift: "candidates.shift();",
    wall: "if(neighbourValue !== -1",
    fresh: "&& (neighbourValue > step || neighbourValue < -1)",
    set: "laverinth[neighbour[0]][neighbour[1]] = step;",
    ret: "return step;",
    reduce: "mult*maps.reduce((add,map)=>solveMaze(map)+add,0),1);",
    log: "console.log(solution);",
  },
  "1:reference": {
    split: '.split("\\n\\n")',
    region: '.map((block) => BigInt(fewestInstructions(block.split("\\n"))))',
    areas: "for (const { robots, shelters } of areas(grid, width)) {",
    scan: 'if (line[column] !== "@" || seen[cell]) continue;',
    pop: "const current = stack.pop()!;",
    robot: 'if (tile === "@") area.robots.push(current);',
    shelter: 'if (tile === "S") area.shelters.push(current);',
    found: "found.push(area);",
    bfs: "const distance = distancesFrom(grid, width, robot);",
    queue: "for (const cell of queue) {",
    dist: "distance[neighbor] = distance[cell] + 1;",
    costs: "return shelters.map((shelter) => distance[shelter]);",
    assign: "total += cheapestAssignment(costs);",
    seed: "rowOfColumn[0] = row;",
    reduced: "const reduced = costs[currentRow - 1][candidate - 1] - rowPotential[currentRow] - columnPotential[candidate];",
    flip: "rowOfColumn[column] = rowOfColumn[before];",
    sum: "if (rowOfColumn[column] !== 0) total += costs[rowOfColumn[column] - 1][column - 1];",
    reduce: ".reduce((product, count) => product * count, 1n);",
    log: "console.log(solve(input).toString());",
  },
  "2:arnau": {
    trim: "const file = String(await Bun.file(path).text()).trim();",
    split: 'const input = file.split("\\n\\n");',
    maps: "const maps=input.map(mazes=>splitColumns(mazes));",
    sepFind: 'if(!mazeLines.find(line=>line[i]!=="#")){',
    sepPush: "separations.push(i);",
    slice: "s=>s.slice(separations[i-1],separations[i]+1)",
    evaluateAll: "maps.forEach(mazes=>mazes.forEach(maze=>evaluateMaze(maze)));",
    evalStart: "const candidates:[number,number][] = [[maze.length-2,maze[0].length-2]];",
    evalWhile: "while(candidates.length!=0){",
    step: "step++;",
    shift: "candidates.shift();",
    wall: "if(neighbourValue !== -1",
    fresh: "&& (neighbourValue > step || neighbourValue < -1)",
    set: "maze[neighbour[0]][neighbour[1]] = step;",
    reduce: "const solution = maps.reduce((mult,mazes)=>solveMultipleMazes(mazes)*mult,1);",
    visited: "const visited = new Map<string,number>();",
    start: "addState(formatCadidate(mazes.map(_=>[1,1]),mazes,0),visited,candidates);",
    loop: "while(!candidates.isEmpty()){",
    dequeue: "const candidate = candidates.dequeue()!;",
    key: "const key = stateKey(candidate.positions);",
    next: "const nextCandidate = formatCadidate(candidate.positions.map((pos,i)=>moveInMaze(mazes[i],pos,dir)),mazes,candidate.steps+1);",
    evaluation: "const evaluation = Math.max(...positions.map((pos,i)=>mazes[i][pos[0]][pos[1]]));",
    goal: "if(nextCandidate.steps===nextCandidate.cost){",
    ret: "return nextCandidate.steps;",
    add: "addState(nextCandidate, visited, candidates);",
    stringify: "return JSON.stringify(positions);",
    seen: "if (visited.has(key)&&(visited.get(key)!<=state.cost)) return;",
    enqueue: "queue.enqueue(state);",
    log: "console.log(solution);",
  },
  "2:reference": {
    split: '.split("\\n\\n")',
    region: '.map((block) => BigInt(fewestBroadcasts(block.split("\\n"))))',
    machines: "const machines = areasWithRobots(region).map((robots) => buildMachine(region, robots));",
    scan: 'if (tileAt(region, cell) !== "@" || area[cell] !== -1) continue;',
    flood: "const neighbor = step(region, current, direction);",
    areaPush: "robotsByArea.push(robots.sort((a, b) => a - b));",
    broadcast: "const moved = broadcast(region, layouts[state], direction);",
    layout: "layouts.push(moved);",
    singles: "const singleBounds = machines.map(distancesToSheltered);",
    single: "distance[before] = distance[state] + 1;",
    pairs: "first.size * second.size <= PAIR_TABLE_LIMIT ? [{ i, j: i + 1 + offset, table: pairDistancesToSheltered(first, second) }] : [],",
    pair: "distance[before] = distance[pair] + 1;",
    startBucket: "buckets[lowerBound(start)] = [{ states: start, steps: 0 }];",
    pop: "const { states, steps } = bucket.pop()!;",
    stale: "if (bestSteps.get(keyOf(states))! < steps) continue;",
    done: "if (states.every((state, i) => machines[i].sheltered[state])) return steps;",
    next: "const nextStates = states.map((state, i) => machines[i].next[state * 4 + direction]);",
    best: "if ((bestSteps.get(key) ?? Infinity) <= steps + 1) continue;",
    bound: "const bound = lowerBound(nextStates);",
    inf: "if (bound === Infinity) continue;",
    push: "(buckets[steps + 1 + bound] ??= []).push({ states: nextStates, steps: steps + 1 });",
    pairTerm: "const distance = table[states[i] * machines[j].size + states[j]];",
    reduce: ".reduce((product, count) => product * count, 1n);",
    log: "console.log(solve(input).toString());",
  },
} as const;

// --- the schedule ----------------------------------------------------------------------------------------

type Kind =
  | "intro"
  | "split"
  | "level"
  | "maze"
  | "ret"
  | "mult"
  | "areas"
  | "bfs"
  | "assign"
  | "evaluate"
  | "start"
  | "dequeue"
  | "sweep"
  | "flood"
  | "machine"
  | "single"
  | "pairs"
  | "pop"
  | "popsweep"
  | "product"
  | "answer";

interface Beat {
  kind: Kind;
  start: number;
  dur: number;
  detail: boolean;
  /** The region shown. */
  region: number;
  /** The maze or area (-1: all of the region's). */
  idx: number;
  /** The level, dequeue or pop (sweeps: the first one). */
  sub: number;
  /** Sweeps: one past the last dequeue or pop. */
  to: number;
  speed: number;
  chapter?: string;
}

interface Schedule {
  beats: Beat[];
  starts: Float64Array;
  answerAt: number;
  duration: number;
}

class Builder {
  beats: Beat[] = [];
  t = 0;
  n = 0;
  add(kind: Kind, dur: number, o: { detail?: boolean; region?: number; idx?: number; sub?: number; to?: number; chapter?: string; speed?: number } = {}) {
    const detail = o.detail ?? true;
    const k = this.n++;
    const speed = o.speed ?? (detail ? Math.min(5, 1 + (k / 12) ** 2) : Math.min(10, 1.5 + (k / 10) ** 2));
    this.beats.push({ kind, start: this.t, dur, detail, region: o.region ?? 0, idx: o.idx ?? -1, sub: o.sub ?? -1, to: o.to ?? -1, speed, chapter: o.chapter });
    this.t += dur;
  }
  done(): Schedule {
    const answerAt = this.t;
    this.add("answer", OUTRO, { chapter: "Answer", speed: 1, region: Math.max(0, (this.beats.at(-1)?.region ?? 0)) });
    return { beats: this.beats, starts: Float64Array.from(this.beats.map((b) => b.start)), answerAt, duration: this.t };
  }
}

function splitBeats(b: Builder, count: number, detail: boolean) {
  b.add("intro", INTRO, { chapter: "Split", speed: 1 });
  for (let r = 0; r < count; r++) b.add("split", detail ? 1.1 : 0.7, { region: r, detail, speed: detail ? 1.5 : 3 });
}

function scheduleArnau1(m: Arnau1Model, detail: boolean): Schedule {
  const b = new Builder();
  splitBeats(b, m.regions.length, detail);
  m.regions.forEach((reg, r) => {
    reg.searches.forEach((s, i) => {
      const chapter = i === 0 ? `Region ${r + 1}` : undefined;
      if (detail) s.levels.forEach((lv, l) => b.add("level", clamp(0.5 + lv.count * 0.06, 0.6, 1.6), { region: r, idx: i, sub: l, chapter: l === 0 ? chapter : undefined }));
      else b.add("maze", 1.2, { region: r, idx: i, detail: false, chapter });
      b.add("ret", detail ? 0.9 : 0.4, { region: r, idx: i, detail });
    });
    b.add("mult", 1, { region: r, speed: 1.5 });
  });
  return b.done();
}

function scheduleReference1(m: Reference1Model, detail: boolean): Schedule {
  const b = new Builder();
  b.add("intro", INTRO, { chapter: "Read", speed: 1 });
  m.regions.forEach((reg, r) => {
    const chapter = `Region ${r + 1}`;
    if (detail) reg.areas.forEach((_, a) => b.add("areas", 1.2, { region: r, idx: a, chapter: a === 0 ? chapter : undefined }));
    else b.add("areas", 1.4, { region: r, detail: false, chapter });
    reg.areas.forEach((_, a) => {
      b.add("bfs", detail ? 1.6 : 0.9, { region: r, idx: a, detail });
      b.add("assign", detail ? 1.5 : 0.5, { region: r, idx: a, detail });
    });
  });
  b.add("product", 1.6, { region: m.regions.length - 1, chapter: "Product", speed: 1 });
  return b.done();
}

/** Arnau's and the reference's A*: the first states in detail, a sweep, and the last one in detail. */
function searchBeats(b: Builder, r: number, total: number, detailed: number, kinds: { one: Kind; sweep: Kind }, durOne: number) {
  const shown = Math.min(detailed, total - 1);
  for (let d = 0; d < shown; d++) b.add(kinds.one, durOne, { region: r, sub: d });
  if (total - 1 > shown) {
    const n = total - 1 - shown;
    b.add(kinds.sweep, clamp(1 + 0.12 * n, 1.2, 4) + 1.4 * Math.log10(1 + n), { region: r, sub: shown, to: total - 1, detail: false, speed: n > 200 ? 2.5 : 1.6 });
  }
  b.add(kinds.one, durOne + 0.6, { region: r, sub: total - 1, speed: 1.2 });
}

function scheduleArnau2(m: Arnau2Model, detail: boolean): Schedule {
  const b = new Builder();
  splitBeats(b, m.regions.length, detail);
  m.regions.forEach((reg, r) => {
    const chapter = r === 0 ? "Evaluate" : undefined;
    if (detail) reg.evaluations.forEach((_, i) => b.add("evaluate", 1.3, { region: r, idx: i, chapter: i === 0 ? chapter : undefined }));
    else b.add("evaluate", 1.5, { region: r, detail: false, chapter });
  });
  m.regions.forEach((reg, r) => {
    b.add("start", 1.4, { region: r, chapter: `Region ${r + 1}`, speed: 1.2 });
    searchBeats(b, r, reg.dequeued.length, detail ? 5 : 2, { one: "dequeue", sweep: "sweep" }, 2.2);
    b.add("mult", 1, { region: r, speed: 1.5 });
  });
  return b.done();
}

function scheduleReference2(m: Reference2Model, detail: boolean): Schedule {
  const b = new Builder();
  b.add("intro", INTRO, { chapter: "Read", speed: 1 });
  m.regions.forEach((reg, r) => {
    b.add("flood", detail ? 1.4 : 0.9, { region: r, chapter: `Region ${r + 1}`, detail });
    b.add("machine", detail ? 1.4 : 0.9, { region: r, detail });
    b.add("single", detail ? 1.5 : 0.9, { region: r, detail });
    b.add("pairs", detail ? 2 : 1.2, { region: r, detail });
    b.add("start", 1.1, { region: r, speed: 1.2 });
    searchBeats(b, r, reg.pops.length, detail ? 4 : 2, { one: "pop", sweep: "popsweep" }, 2);
  });
  b.add("product", 1.6, { region: m.regions.length - 1, chapter: "Product", speed: 1 });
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

function autoSpeedOf(s: Schedule): (t: number) => number {
  return (t) => {
    if (t >= s.answerAt) return 1;
    const { beat } = beatAt(s, t);
    return Math.min(beat.speed, 1 + Math.max(0, s.answerAt - t) / BRAKE);
  };
}

// --- theme and scene -------------------------------------------------------------------------------------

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
  /** Wide regions: the chart's place beside the panel, under the grid. */
  slot?: Rect;
}

/**
 * The panel goes to the right, or, when the regions are wide enough that the
 * grid's cells grow by having the whole width, under the grid (part 2: with
 * the chart beside it).
 */
function frameOf(width: number, height: number, regions: Region[], part: Part): Frame {
  const W = Math.max(...regions.map((r) => r.w));
  const H = Math.max(...regions.map((r) => r.h));
  const chartH = part === 2 ? clamp((height - TOP - PAD) * 0.32, 80, 170) + 14 : 0;
  const bottomH = clamp(height * 0.4, 190, 270);
  const sideCell = Math.min((width - clamp(width * 0.3, 240, 330) - 3 * PAD) / W, (height - TOP - PAD - 46 - chartH) / H);
  const wideCell = Math.min((width - 2 * PAD) / W, (height - TOP - bottomH - 2 * PAD - 46) / H);
  if (width >= 640 && wideCell > sideCell * 1.15) {
    const y = height - PAD - bottomH;
    const plane = { x: PAD, y: TOP, w: width - 2 * PAD, h: y - PAD - TOP };
    if (part === 1) return { plane, side: { x: PAD, y, w: width - 2 * PAD, h: bottomH } };
    const sideW = clamp((width - 3 * PAD) * 0.46, 240, 420);
    return { plane, side: { x: PAD, y, w: sideW, h: bottomH }, slot: { x: 2 * PAD + sideW, y, w: width - 3 * PAD - sideW, h: bottomH } };
  }
  if (width < 640) {
    const sideH = 190;
    return { plane: { x: PAD, y: TOP, w: width - 2 * PAD, h: height - TOP - sideH - 2 * PAD }, side: { x: PAD, y: height - PAD - sideH, w: width - 2 * PAD, h: sideH } };
  }
  const sideW = clamp(width * 0.3, 240, 330);
  return { plane: { x: PAD, y: TOP, w: width - sideW - 3 * PAD, h: height - TOP - PAD }, side: { x: width - PAD - sideW, y: TOP, w: sideW, h: height - TOP - PAD } };
}

interface Scene extends Frame {
  ctx: CanvasRenderingContext2D;
  theme: Theme;
  width: number;
  height: number;
  part: Part;
  model: Day10Model;
  regions: Region[];
  schedule: Schedule;
  status(text: string): void;
}

// --- drawing helpers ------------------------------------------------------------------------------------

function drawLabel(scene: Scene, text: string, x: number, y: number, align: "left" | "right" | "center", color: string, size = 10) {
  const { ctx, theme } = scene;
  ctx.font = `${size}px ${theme.font}`;
  const w = ctx.measureText(text).width + 8;
  const h = size + 5;
  const left = clamp(align === "left" ? x : align === "right" ? x - w : x - w / 2, 2, scene.width - w - 2);
  y = clamp(y, h / 2 + 2, scene.height - h / 2 - 2);
  const alpha = ctx.globalAlpha;
  ctx.globalAlpha = alpha * 0.88;
  ctx.fillStyle = theme.surface;
  ctx.beginPath();
  ctx.roundRect(left, y - h / 2, w, h, 4);
  ctx.fill();
  ctx.globalAlpha = alpha;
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
  room() {
    return this.scene.side.y + this.scene.side.h - 8 - this.y;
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

function drawHud(scene: Scene, bits: string[]) {
  const { ctx, theme } = scene;
  ctx.font = `11px ${theme.font}`;
  ctx.fillStyle = theme.muted;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  let text = bits.join(" · ");
  const max = scene.width - 2 * PAD;
  while (text.length > 8 && ctx.measureText(text).width > max) text = text.slice(0, -2);
  ctx.fillText(text, PAD, HUD_Y);
}

function drawAnswer(scene: Scene, t: number, text: string) {
  const { ctx, theme, plane } = scene;
  const from = scene.schedule.answerAt;
  if (t < from) return;
  const p = ease(clamp((t - from) / 0.6, 0, 1));
  ctx.font = `700 17px ${theme.font}`;
  const w = Math.min(plane.w - 20, Math.max(220, ctx.measureText(text).width + 40));
  const h = 46;
  const x = plane.x + (plane.w - w) / 2;
  const y = plane.y + plane.h * 0.5 - h / 2;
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
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, x + w / 2, y + h / 2 + 1);
  ctx.restore();
}

// --- the region on the canvas ---------------------------------------------------------------------------

interface Layout {
  tabs: Rect;
  grid: Rect;
  chart?: Rect;
  cell: number;
  ox: number;
  oy: number;
}

function layoutOf(scene: Scene, region: Region, chart: boolean): Layout {
  const { plane, slot } = scene;
  const tabs = { x: plane.x, y: plane.y, w: plane.w, h: 24 };
  if (slot) {
    const grid = { x: plane.x, y: plane.y + 46, w: plane.w, h: plane.h - 46 };
    const cell = Math.max(3, Math.min(grid.w / region.w, grid.h / region.h, 44));
    return { tabs, grid, chart: chart ? slot : undefined, cell, ox: grid.x + (grid.w - cell * region.w) / 2, oy: grid.y + (grid.h - cell * region.h) / 2 };
  }
  const chartH = chart ? clamp(plane.h * 0.32, 80, 170) : 0;
  const grid = { x: plane.x, y: plane.y + 46, w: plane.w, h: plane.h - 46 - (chart ? chartH + 14 : 0) };
  const cell = Math.max(3, Math.min(grid.w / region.w, grid.h / region.h, 44));
  const ox = grid.x + (grid.w - cell * region.w) / 2;
  const oy = grid.y + (grid.h - cell * region.h) / 2;
  return { tabs, grid, chart: chart ? { x: plane.x, y: plane.y + plane.h - chartH, w: plane.w, h: chartH } : undefined, cell, ox, oy };
}

const cellXY = (L: Layout, row: number, col: number): [number, number] => [L.ox + col * L.cell, L.oy + row * L.cell];
const cellCenter = (L: Layout, row: number, col: number): [number, number] => [L.ox + (col + 0.5) * L.cell, L.oy + (row + 0.5) * L.cell];

interface CellStyle {
  /** Fill over the open cell. */
  fill?: string;
  alpha?: number;
  /** Text written in the cell. */
  text?: string;
  color?: string;
  bold?: boolean;
}

/** The region: walls, open cells (with `style`), shelters and the robots' starting cells. */
function drawRegion(scene: Scene, L: Layout, region: Region, style: (row: number, col: number) => CellStyle | undefined, opts: { robots?: boolean; columns?: Set<number> } = {}) {
  const { ctx, theme } = scene;
  const s = L.cell;
  for (let r = 0; r < region.h; r++) {
    const line = region.lines[r]!;
    for (let c = 0; c < region.w; c++) {
      const [x, y] = cellXY(L, r, c);
      const ch = line[c];
      if (ch === "#") {
        ctx.fillStyle = opts.columns?.has(c) ? theme.inkSoft : theme.inkTint;
        ctx.fillRect(x, y, s + 0.5, s + 0.5);
        continue;
      }
      const st = style(r, c);
      if (st?.fill) {
        ctx.globalAlpha = st.alpha ?? 1;
        ctx.fillStyle = st.fill;
        ctx.fillRect(x + 0.5, y + 0.5, s - 1, s - 1);
        ctx.globalAlpha = 1;
      }
      if (ch === "S") {
        ctx.strokeStyle = theme.muted;
        ctx.lineWidth = 1;
        ctx.strokeRect(x + s * 0.12 + 0.5, y + s * 0.12 + 0.5, s * 0.76 - 1, s * 0.76 - 1);
      }
      if (st?.text !== undefined && s >= 9) {
        ctx.fillStyle = st.color ?? theme.muted;
        ctx.font = `${st.bold ? "700 " : ""}${Math.round(clamp(s * (st.text.length > 2 ? 0.36 : 0.46), 6, 15))}px ${theme.font}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(st.text, x + s / 2, y + s / 2 + 0.5);
      } else if (ch === "S" && s >= 9) {
        ctx.fillStyle = theme.muted;
        ctx.font = `${Math.round(clamp(s * 0.46, 6, 15))}px ${theme.font}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("S", x + s / 2, y + s / 2 + 0.5);
      } else if (ch === "@" && opts.robots) {
        drawRobot(scene, L, r, c, theme.accent, 1);
      }
    }
  }
  // Grid dots on the cell corners.
  if (s >= 10) {
    ctx.fillStyle = theme.gridDot;
    for (let r = 0; r <= region.h; r++) for (let c = 0; c <= region.w; c++) ctx.fillRect(L.ox + c * s - 0.5, L.oy + r * s - 0.5, 1, 1);
  }
  ctx.strokeStyle = theme.inkSoft;
  ctx.lineWidth = 1;
  ctx.strokeRect(L.ox + 0.5, L.oy + 0.5, region.w * s - 1, region.h * s - 1);
}

function drawRobot(scene: Scene, L: Layout, row: number, col: number, color: string, alpha: number, hollow = false) {
  const { ctx } = scene;
  const [x, y] = cellCenter(L, row, col);
  ctx.globalAlpha = alpha;
  ctx.beginPath();
  ctx.arc(x, y, Math.max(2, L.cell * 0.3), 0, Math.PI * 2);
  if (hollow) {
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  } else {
    ctx.fillStyle = color;
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function ringCell(scene: Scene, L: Layout, row: number, col: number, color: string, width = 2) {
  const { ctx } = scene;
  const [x, y] = cellXY(L, row, col);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.strokeRect(x + 1, y + 1, L.cell - 2, L.cell - 2);
}

function arrow(scene: Scene, L: Layout, from: [number, number], to: [number, number], color: string, alpha = 1) {
  const { ctx } = scene;
  const [x1, y1] = cellCenter(L, from[0], from[1]);
  const [x2, y2] = cellCenter(L, to[0], to[1]);
  if (x1 === x2 && y1 === y2) return;
  const a = Math.atan2(y2 - y1, x2 - x1);
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2 - Math.cos(a) * L.cell * 0.2, y2 - Math.sin(a) * L.cell * 0.2);
  ctx.stroke();
  const size = Math.max(3, L.cell * 0.22);
  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - size * Math.cos(a - 0.5), y2 - size * Math.sin(a - 0.5));
  ctx.lineTo(x2 - size * Math.cos(a + 0.5), y2 - size * Math.sin(a + 0.5));
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = 1;
}

/** The strip of regions above the grid: each one's count once it is known. */
function drawTabs(scene: Scene, L: Layout, current: number, counts: (string | undefined)[]) {
  const { ctx, theme } = scene;
  const n = counts.length;
  const w = Math.min(130, (L.tabs.w - (n - 1) * 6) / n);
  counts.forEach((count, i) => {
    const x = L.tabs.x + i * (w + 6);
    ctx.fillStyle = i === current ? theme.inkTint : theme.surface;
    ctx.strokeStyle = i === current ? theme.accent : theme.border;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(x + 0.5, L.tabs.y + 0.5, w - 1, L.tabs.h - 1, 5);
    ctx.fill();
    ctx.stroke();
    ctx.font = `${i === current ? "700 " : ""}10px ${theme.font}`;
    ctx.fillStyle = i === current ? theme.accent : theme.muted;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    let text = `R${i + 1}${count !== undefined ? ` · ${count}` : ""}`;
    while (text.length > 3 && ctx.measureText(text).width > w - 10) text = text.slice(0, -1);
    ctx.fillText(text, x + 6, L.tabs.y + L.tabs.h / 2 + 0.5);
  });
}

/** Bars of how many states were taken off the queue at each cost; `mark` is the answer. */
function drawHistogram(scene: Scene, rect: Rect, title: string, counts: Map<number, number>, lo: number, hi: number, mark: number | undefined, current: number | undefined) {
  const { ctx, theme } = scene;
  ctx.strokeStyle = theme.border;
  ctx.lineWidth = 1;
  ctx.strokeRect(rect.x + 0.5, rect.y + 0.5, rect.w - 1, rect.h - 1);
  ctx.font = `10px ${theme.font}`;
  ctx.fillStyle = theme.muted;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(`${title} · log scale`, rect.x + 8, rect.y + 10);
  const span = Math.max(1, hi - lo + 1);
  const inner = { x: rect.x + 8, y: rect.y + 34, w: rect.w - 16, h: rect.h - 52 };
  const bw = Math.min(inner.w / span, 34);
  inner.x += (inner.w - bw * span) / 2;
  let max = 1;
  for (const v of counts.values()) max = Math.max(max, v);
  for (let c = lo; c <= hi; c++) {
    const v = counts.get(c) ?? 0;
    const x = inner.x + (c - lo) * bw;
    const h = v > 0 ? Math.max(1.5, (inner.h * Math.log1p(v)) / Math.log1p(max)) : 0;
    ctx.fillStyle = c === current ? theme.accent : theme.inkSoft;
    ctx.fillRect(x + 1, inner.y + inner.h - h, Math.max(1, bw - 2), h);
    if (bw >= 16 || c === lo || c === hi || c === mark) {
      ctx.fillStyle = c === mark ? theme.accent : theme.muted;
      ctx.textAlign = "center";
      ctx.fillText(String(c), x + bw / 2, inner.y + inner.h + 9);
    }
    if (v > 0 && bw >= 22 && c === current) {
      ctx.fillStyle = theme.accent;
      ctx.fillText(fmt(v), x + bw / 2, inner.y + inner.h - h - 7);
    }
  }
  if (mark !== undefined && mark >= lo && mark <= hi) {
    const x = inner.x + (mark - lo + 0.5) * bw;
    ctx.strokeStyle = theme.accent;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(x, inner.y - 4);
    ctx.lineTo(x, inner.y + inner.h);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

// --- part 1, Arnau ----------------------------------------------------------------------------------------

/** Arnau's mazes: how far each search has gone, in checks (-1: not started, Infinity: done). */
function arnauProgress(searches: ArnauSearch[], beat: Beat, frac: number, region: number): number[] {
  return searches.map((s, i) => {
    if (beat.region > region) return Infinity;
    if (beat.region < region) return -1;
    if (beat.kind === "split" || beat.kind === "intro") return -1;
    if (beat.kind === "level" || beat.kind === "evaluate" || beat.kind === "maze") {
      if (beat.idx === -1) {
        // The whole region in one beat: the mazes one after another.
        const total = searches.reduce((sum, x) => sum + x.checks.length, 0);
        let before = 0;
        for (let j = 0; j < i; j++) before += searches[j]!.checks.length;
        return clamp(frac * total - before, -1, s.checks.length);
      }
      if (i < beat.idx) return Infinity;
      if (i > beat.idx) return -1;
      if (beat.kind === "level") {
        const lv = s.levels[beat.sub]!;
        return lv.first + frac * lv.count;
      }
      return frac * s.checks.length;
    }
    if (beat.kind === "ret") return i <= beat.idx ? Infinity : -1;
    return Infinity;
  });
}

/** Cells of a maze numbered by its search, `p` checks in. */
function arnauStyles(scene: Scene, searches: ArnauSearch[], progress: number[], faded: boolean): Map<string, CellStyle> {
  const { theme } = scene;
  const styles = new Map<string, CellStyle>();
  searches.forEach((s, i) => {
    const p = progress[i]!;
    if (p < 0) return;
    const { w, col0 } = s.maze;
    const levelNow = p === Infinity ? -1 : (s.checks[Math.min(s.checks.length - 1, Math.floor(p))] ? levelOfCheck(s, Math.floor(p)) : -1);
    for (let cell = 0; cell < s.setAt.length; cell++) {
      const at = s.setAt[cell]!;
      if (at < 0 || at >= p) continue;
      const value = s.values[cell]!;
      const fresh = levelNow >= 0 && value === s.levels[levelNow]!.step;
      styles.set(`${Math.floor(cell / w)},${col0 + (cell % w)}`, {
        text: String(value),
        color: fresh ? theme.accent : faded ? theme.muted : theme.text,
        bold: fresh,
        fill: theme.inkTint,
        alpha: fresh ? 1 : 0.6,
      });
    }
  });
  return styles;
}

function levelOfCheck(s: ArnauSearch, check: number): number {
  let lo = 0;
  let hi = s.levels.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (s.levels[mid]!.first <= check) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

const local = (w: number, cell: number) => `[${Math.floor(cell / w)},${cell % w}]`;

/** The separator columns `splitColumns` has found so far. */
function separatorsShown(checks: { i: number; wall: boolean }[], beat: Beat, frac: number, region: number): Set<number> {
  const shown = new Set<number>();
  if (beat.kind === "intro") return shown;
  const upto = beat.kind === "split" && beat.region === region ? Math.floor(frac * 1.15 * checks.length) : beat.kind === "split" && beat.region < region ? 0 : checks.length;
  checks.slice(0, upto).forEach((c) => c.wall && shown.add(c.i));
  return shown;
}

function drawArnau1(scene: Scene, t: number, m: Arnau1Model) {
  const { theme } = scene;
  const { beat, frac } = beatAt(scene.schedule, t);
  const done = t >= scene.schedule.answerAt;
  const r = beat.region;
  const reg = m.regions[r]!;
  const L = layoutOf(scene, reg.region, false);
  const progress = arnauProgress(reg.searches, beat, frac, r);
  const styles = arnauStyles(scene, reg.searches, progress, false);
  const columns = separatorsShown(reg.checks, beat, frac, r);
  drawRegion(scene, L, reg.region, (row, col) => styles.get(`${row},${col}`), { robots: true, columns });
  const sumsKnown = m.regions.map((x, i) => (i < r || (i === r && (beat.kind === "mult" || done)) ? String(x.sum) : undefined));
  drawTabs(scene, L, r, sumsKnown);

  // The search under way: the candidate and the neighbour it checks.
  const i = beat.idx;
  const s = i >= 0 ? reg.searches[i] : undefined;
  if (s && beat.kind === "level") {
    const p = Math.floor(progress[i]!);
    const check = s.checks[Math.min(p, s.checks.length - 1)]!;
    const { w, col0 } = s.maze;
    ringCell(scene, L, Math.floor(check.from / w), col0 + (check.from % w), theme.accent);
    ringCell(scene, L, Math.floor(check.to / w), col0 + (check.to % w), check.set ? theme.accent : theme.muted, 1);
  }
  // Each finished maze's `step` over it.
  reg.searches.forEach((x, j) => {
    const [mx] = cellXY(L, 0, x.maze.col0 + x.maze.w / 2);
    if (progress[j] === Infinity || (beat.kind === "ret" && j === i)) drawLabel(scene, `step = ${x.step}`, mx, L.oy - 8, "center", j === i && beat.kind === "ret" ? theme.accent : theme.muted, 10);
    else if (j === i && s) drawLabel(scene, `step = ${s.levels[levelOfCheck(s, Math.min(s.checks.length - 1, Math.floor(progress[j]!)))]!.step}`, mx, L.oy - 8, "center", theme.accent, 10);
  });
  if (beat.kind === "split") {
    for (const c of columns) {
      const [x] = cellCenter(L, 0, c);
      drawLabel(scene, `i = ${c}`, x, L.oy + L.cell * reg.region.h + 10, "center", theme.accent, 9);
    }
  }

  // Side panel.
  const rows = drawSidePanel(scene, "day10-1-arnau.ts · solveMaze, BFS from S");
  rows.line(`region ${r + 1} / ${m.regions.length} · ${reg.searches.length} mazes`, theme.text, 11, true);
  rows.line(`separations [0,${[...columns].join(",")}${columns.size ? "," : ""}${reg.region.w - 1}]`, theme.muted, 10);
  rows.gap(4);
  if (s) {
    const lv = beat.kind === "level" ? s.levels[beat.sub]! : s.levels.at(-1)!;
    rows.line(`maze ${i + 1}: exit [1,1], start ${local(s.maze.w, (s.maze.h - 2) * s.maze.w + s.maze.w - 2)}`, theme.text);
    rows.line(`step = ${beat.kind === "ret" ? s.step : lv.step}`, theme.accent, 12, true);
    if (beat.kind === "level") {
      const p = Math.min(s.checks.length - 1, Math.floor(progress[i]!));
      const c = s.checks[p]!;
      rows.line(`candidates ${list(lv.candidates.map((x) => local(s.maze.w, x)), 3)}`, theme.muted, 10);
      rows.line(`candidate ${local(s.maze.w, c.from)} → neighbour ${local(s.maze.w, c.to)}`, theme.text, 10);
      rows.line(`neighbourValue ${c.value}${c.set ? ` → ${lv.step}` : c.value === -1 ? " (wall)" : " (numbered)"}`, c.set ? theme.accent : theme.muted, 10);
    } else if (beat.kind === "ret") {
      rows.line(`[1,1] numbered: return step`, theme.text, 10);
      const blank = s.values.filter((v) => v < -1).length;
      rows.line(`${blank} cells never numbered`, theme.muted, 10);
    }
    rows.gap(4);
  }
  rows.line("add, maze by maze", theme.muted, 10);
  const steps = reg.searches.map((x, j) => (progress[j] === Infinity ? String(x.step) : "·"));
  rows.line(`${steps.join(" + ")} = ${reg.searches.reduce((a, x, j) => a + (progress[j] === Infinity ? x.step : 0), 0)}`, theme.text, 11);
  rows.gap(4);
  const multIdx = beat.kind === "mult" || done ? r : r - 1;
  rows.line(`mult = ${multIdx >= 0 ? fmt(m.products[multIdx]!) : 1}`, theme.text, 12, true);
  m.regions.forEach((x, j) => j <= multIdx && rows.line(`  × ${x.sum}`, theme.muted, 10));

  const totalChecks = m.regions.reduce((a, x) => a + x.searches.reduce((b, y) => b + y.checks.length, 0), 0);
  drawHud(scene, [`${m.regions.length} REGIONS`, `${m.regions.reduce((a, x) => a + x.searches.length, 0)} MAZES`, "BFS FROM EACH S", "STOPS AT @", `${fmt(totalChecks)} NEIGHBOUR CHECKS`]);
  drawAnswer(scene, t, `solution = ${m.printed}`);
  scene.status(
    done
      ? `Answer: ${m.printed}`
      : beat.kind === "split" || beat.kind === "intro"
        ? `splitColumns · region ${r + 1} / ${m.regions.length}`
        : `region ${r + 1} / ${m.regions.length} · maze ${Math.max(1, i + 1)} / ${reg.searches.length}${s ? ` · step ${beat.kind === "level" ? s.levels[beat.sub]!.step : s.step}` : ""} · mult ${fmt(multIdx >= 0 ? m.products[multIdx]! : 1)}`,
  );
}

function traceArnau1(scene: Scene, t: number, m: Arnau1Model): Trace {
  const code = CODE["1:arnau"];
  const { beat, frac } = beatAt(scene.schedule, t);
  if (t >= scene.schedule.answerAt) return { line: code.log, vars: { solution: m.printed } };
  const reg = m.regions[beat.region]!;
  if (beat.kind === "intro") return frac < 0.5 ? { line: code.trim, vars: {} } : { line: code.split, vars: { "input.length": m.regions.length } };
  if (beat.kind === "split") {
    const k = Math.min(reg.checks.length - 1, Math.floor(frac * 1.15 * reg.checks.length));
    const c = reg.checks[Math.max(0, k)];
    if (frac < 0.1) return { line: code.maps, vars: { "laverinthLines.length": reg.region.h, "laverinthLines[1].length": reg.region.w } };
    if (!c || frac > 0.9) return { line: code.slice, vars: { "separatedLaverinths.length": reg.searches.length } };
    return { line: c.wall ? code.sepPush : code.sepFind, vars: { i: c.i } };
  }
  const s = beat.idx >= 0 ? reg.searches[beat.idx] : undefined;
  if (beat.kind === "level" && s) {
    const lv = s.levels[beat.sub]!;
    if (frac < 0.08) return beat.sub === 0 ? { line: code.start, vars: { candidates: `[${local(s.maze.w, lv.candidates[0]!)}]` } } : { line: code.step, vars: { step: lv.step } };
    const p = Math.min(lv.first + lv.count - 1, Math.floor(lv.first + frac * lv.count));
    const c = s.checks[p]!;
    const vars = { step: lv.step, candidate: local(s.maze.w, c.from), neighbour: local(s.maze.w, c.to), neighbourValue: c.value };
    if ((p - lv.first) % 4 === 0 && frac * lv.count * 4 - Math.floor(frac * lv.count * 4) < 0.3) return { line: code.shift, vars: { step: lv.step, candidate: local(s.maze.w, c.from) } };
    return { line: c.set ? code.set : c.value === -1 ? code.wall : code.fresh, vars };
  }
  if (beat.kind === "maze" && s) {
    const p = Math.min(s.checks.length - 1, Math.floor(frac * s.checks.length));
    return { line: code.while, vars: { step: s.levels[levelOfCheck(s, p)]!.step, "laverinth[1][1]": frac < 0.98 ? -2 : s.step } };
  }
  if (beat.kind === "ret" && s) return { line: code.ret, vars: { step: s.step } };
  const sums = m.regions.slice(0, beat.region + 1).map((x) => x.sum);
  return { line: code.reduce, vars: { add: reg.sum, mult: m.products[beat.region]!, sums: list(sums) } };
}

// --- part 1, the reference ---------------------------------------------------------------------------

function drawReference1(scene: Scene, t: number, m: Reference1Model) {
  const { theme } = scene;
  const { beat, frac } = beatAt(scene.schedule, t);
  const done = t >= scene.schedule.answerAt;
  const r = beat.region;
  const reg = m.regions[r]!;
  const W = reg.region.w;
  const L = layoutOf(scene, reg.region, false);
  const styles = new Map<number, CellStyle>();
  const floodShown = (a: number): number => {
    const n = reg.areas[a]!.area.order.length;
    if (beat.kind === "intro") return 0;
    if (beat.kind !== "areas") return n;
    if (beat.idx === -1) {
      const total = reg.areas.reduce((s, x) => s + x.area.order.length, 0);
      const before = reg.areas.slice(0, a).reduce((s, x) => s + x.area.order.length, 0);
      return clamp(Math.floor(frac * total) - before, 0, n);
    }
    return a < beat.idx ? n : a > beat.idx ? 0 : Math.floor(frac * n);
  };
  const bfsShown = (a: number): number => {
    const order = reg.areas[a]!.bfs[0]?.order.length ?? 0;
    if (beat.kind === "intro" || beat.kind === "areas") return 0;
    if (beat.kind === "product" || beat.kind === "answer") return order;
    if (a < beat.idx) return order;
    if (a > beat.idx) return 0;
    return beat.kind === "bfs" ? Math.floor(frac * order) : order;
  };
  reg.areas.forEach((x, a) => {
    const flood = floodShown(a);
    x.area.order.slice(0, flood).forEach((cell) => styles.set(cell, { fill: theme.inkTint, alpha: 0.7 }));
    for (const b of x.bfs) {
      const shown = bfsShown(a);
      const current = a === beat.idx && (beat.kind === "bfs" || beat.kind === "assign");
      b.order.slice(0, shown).forEach((cell, k) => {
        const fresh = current && beat.kind === "bfs" && k >= shown - 4;
        styles.set(cell, { fill: theme.inkTint, alpha: 0.8, text: String(b.distance[cell]), color: fresh ? theme.accent : current ? theme.text : theme.muted, bold: fresh });
      });
    }
  });
  drawRegion(scene, L, reg.region, (row, col) => styles.get(row * W + col), { robots: true });
  const totals = m.regions.map((x, i) => (i < r || (i === r && (beat.kind === "product" || done || (beat.kind === "assign" && beat.idx === reg.areas.length - 1 && frac > 0.7))) ? String(x.total) : undefined));
  drawTabs(scene, L, r, totals);

  const a = beat.idx;
  const x = a >= 0 ? reg.areas[a] : undefined;
  const at = (cell: number): [number, number] => [Math.floor(cell / W), cell % W];
  if (beat.kind === "areas") {
    reg.areas.forEach((y, j) => {
      const n = floodShown(j);
      if (n > 0 && n < y.area.order.length) ringCell(scene, L, ...at(y.area.order[n - 1]!), theme.accent);
    });
  }
  if (x && beat.kind === "bfs") {
    const b = x.bfs[0]!;
    const n = bfsShown(a);
    if (n > 0) ringCell(scene, L, ...at(b.order[n - 1]!), theme.accent);
  }
  if (x && beat.kind === "assign") {
    for (const shelter of x.area.shelters) ringCell(scene, L, ...at(shelter), theme.accent);
    const [sx, sy] = cellCenter(L, ...at(x.area.shelters[0]!));
    drawLabel(scene, `costs ${JSON.stringify(x.hungarian.costs)}`, sx, sy + L.cell * 0.9, "center", theme.accent, 10);
  }

  const rows = drawSidePanel(scene, "day10-1-reference.ts · BFS from @, Hungarian");
  rows.line(`region ${r + 1} / ${m.regions.length} · width ${W}`, theme.text, 11, true);
  rows.line(`areas: ${reg.areas.length} · robots ${reg.areas.reduce((s, y) => s + y.area.robots.length, 0)} · shelters ${reg.areas.reduce((s, y) => s + y.area.shelters.length, 0)}`, theme.muted, 10);
  rows.gap(4);
  if (beat.kind === "areas") {
    const popped = reg.areas.reduce((s, _, j) => s + floodShown(j), 0);
    rows.line("areas(grid, width): stack flood from each @", theme.text, 10);
    rows.line(`stack.pop() × ${popped}`, theme.accent, 11, true);
    rows.line("neighbours: up, down, left, right", theme.muted, 10);
  } else if (x) {
    const b = x.bfs[0]!;
    rows.line(`area ${a + 1}: robots ${list(x.area.robots)} · shelters ${list(x.area.shelters)}`, theme.text, 10);
    rows.line(`distancesFrom(${b.robot}): queue ${bfsShown(a)} / ${b.order.length}`, beat.kind === "bfs" ? theme.accent : theme.text, 11, beat.kind === "bfs");
    if (beat.kind === "assign") {
      const h = x.hungarian;
      const c = h.costs[0]![0]!;
      rows.line(`costs = ${JSON.stringify(h.costs)}`, theme.text, 11);
      if (h.costs.length === 1 && h.costs[0]!.length === 1) {
        rows.line(`rowOfColumn[0] = 1 · reduced = ${c} · delta = ${c}`, theme.muted, 10);
        rows.line(`flip: rowOfColumn[1] = 1`, theme.muted, 10);
      }
      rows.line(`cheapestAssignment → ${h.total}`, theme.accent, 11, true);
    }
    rows.gap(4);
  }
  const doneAreas = beat.kind === "product" || done ? reg.areas.length : beat.kind === "assign" && frac > 0.7 ? a + 1 : Math.max(0, a);
  rows.line(`total = ${reg.areas.slice(0, beat.kind === "areas" ? 0 : doneAreas).reduce((s, y) => s + y.hungarian.total, 0)}`, theme.text, 12, true);
  rows.gap(4);
  const known = m.regions.slice(0, beat.kind === "product" || done ? m.regions.length : r).map((y) => y.total);
  rows.line(`regions so far ${list(known, 8)}`, theme.muted, 10);
  if (beat.kind === "product" || done) {
    const k = Math.min(m.regions.length, Math.floor((done ? 1 : frac) * (m.regions.length + 1)));
    rows.line(`product = ${(k > 0 ? m.products[k - 1]! : 1n).toString()}n`, theme.accent, 12, true);
  }

  const cells = m.regions.reduce((s, y) => s + y.areas.reduce((u, z) => u + z.bfs.reduce((v, b) => v + b.order.length, 0), 0), 0);
  drawHud(scene, [`${m.regions.length} REGIONS`, `${m.regions.reduce((s, y) => s + y.areas.length, 0)} AREAS`, "FLOOD, THEN BFS FROM EACH @", `${fmt(cells)} CELLS DISTANCED`, "BIGINT PRODUCT"]);
  drawAnswer(scene, t, `${m.printed}`);
  scene.status(
    done
      ? `Answer: ${m.printed}`
      : beat.kind === "product"
        ? `product of ${m.regions.length} totals`
        : `region ${r + 1} / ${m.regions.length} · ${beat.kind === "areas" ? "areas" : `area ${a + 1} / ${reg.areas.length}`} · total ${reg.areas.slice(0, beat.kind === "areas" ? 0 : doneAreas).reduce((s, y) => s + y.hungarian.total, 0)}`,
  );
}

function traceReference1(scene: Scene, t: number, m: Reference1Model): Trace {
  const code = CODE["1:reference"];
  const { beat, frac } = beatAt(scene.schedule, t);
  if (t >= scene.schedule.answerAt) return { line: code.log, vars: { product: `${m.printed}n` } };
  if (beat.kind === "intro") return { line: code.split, vars: { blocks: m.regions.length } };
  if (beat.kind === "product") {
    const k = Math.min(m.regions.length, Math.floor(frac * (m.regions.length + 1)));
    return { line: code.reduce, vars: { count: k > 0 ? `${m.regions[k - 1]!.total}n` : "-", product: `${(k > 0 ? m.products[k - 1]! : 1n).toString()}n` } };
  }
  const reg = m.regions[beat.region]!;
  const width = reg.region.w;
  if (beat.kind === "areas") {
    const areas = beat.idx === -1 ? reg.areas : [reg.areas[beat.idx]!];
    if (frac < 0.06) return beat.idx <= 0 ? { line: code.region, vars: { "grid.length": reg.region.h, width } } : { line: code.scan, vars: { cell: areas[0]!.area.order[0]!, column: areas[0]!.area.order[0]! % width } };
    const total = areas.reduce((s, x) => s + x.area.order.length, 0);
    let k = Math.min(total - 1, Math.floor(frac * total));
    for (const x of areas) {
      if (k < x.area.order.length) {
        const current = x.area.order[k]!;
        const tile = reg.region.lines[Math.floor(current / width)]![current % width];
        if (k === 0) return { line: code.robot, vars: { current, "area.robots": `[${current}]` } };
        if (k === x.area.order.length - 1 && frac > 0.92) return { line: code.found, vars: { "area.robots": list(x.area.robots), "area.shelters": list(x.area.shelters) } };
        return { line: tile === "S" ? code.shelter : tile === "@" ? code.robot : code.pop, vars: { current, "stack.length": "…" } };
      }
      k -= x.area.order.length;
    }
    return { line: code.found, vars: {} };
  }
  const x = reg.areas[beat.idx]!;
  const b = x.bfs[0]!;
  if (beat.kind === "bfs") {
    if (frac < 0.08) return { line: code.areas, vars: { robots: list(x.area.robots), shelters: list(x.area.shelters) } };
    if (frac < 0.16) return { line: code.bfs, vars: { robot: b.robot } };
    const k = Math.min(b.order.length - 1, Math.floor(frac * b.order.length));
    const cell = b.order[k]!;
    return { line: frac < 0.95 ? code.dist : code.queue, vars: { neighbor: cell, "distance[neighbor]": b.distance[cell]!, "queue.length": k + 1 } };
  }
  const h = x.hungarian;
  const total = reg.areas.slice(0, beat.idx + 1).reduce((s, y) => s + y.hungarian.total, 0);
  if (frac < 0.2) return { line: code.costs, vars: { shelters: list(x.area.shelters), costs: JSON.stringify(h.costs) } };
  if (frac < 0.4) return { line: code.seed, vars: { row: 1 } };
  if (frac < 0.6) return { line: code.reduced, vars: { currentRow: 1, candidate: 1, reduced: h.costs[0]![0]! } };
  if (frac < 0.7) return { line: code.flip, vars: { column: 1, before: 0 } };
  if (frac < 0.85) return { line: code.sum, vars: { total: h.total } };
  return { line: code.assign, vars: { total } };
}

// --- part 2, Arnau ---------------------------------------------------------------------------------------

/** The robots' cells of one of Arnau's states, as region rows and columns. */
function arnauCells(reg: Arnau2Region, state: number): [number, number][] {
  return reg.evaluations.map((e, i) => {
    const p = reg.positions[state * reg.n + i]!;
    return [Math.floor(p / e.maze.w), e.maze.col0 + (p % e.maze.w)];
  });
}

/** Heat (dequeued robots per cell) and dequeues per cost, kept between frames while time moves forward. */
class Tally {
  region = -1;
  upto = 0;
  heat = new Int32Array(0);
  costs = new Map<number, number>();
  maxHeat = 0;
  at(region: number, size: number, idOf: (k: number) => number, cells: (id: number) => number[], cost: (id: number) => number, upto: number) {
    if (region !== this.region || upto < this.upto) {
      this.region = region;
      this.upto = 0;
      this.heat = new Int32Array(size);
      this.costs = new Map();
      this.maxHeat = 0;
    }
    for (; this.upto < upto; this.upto++) {
      const id = idOf(this.upto);
      for (const c of cells(id)) {
        const v = ++this.heat[c]!;
        if (v > this.maxHeat) this.maxHeat = v;
      }
      const f = cost(id);
      this.costs.set(f, (this.costs.get(f) ?? 0) + 1);
    }
    return this;
  }
}

interface SearchScene extends Scene {
  tally: Tally;
}

/** Dequeues done by a beat at `frac`: in a sweep, a share of its range. */
function dequeuesDone(beat: Beat, frac: number, total: number): number {
  if (beat.kind === "dequeue" || beat.kind === "pop") return beat.sub + 1;
  if (beat.kind === "sweep" || beat.kind === "popsweep") return beat.sub + Math.floor(frac * (beat.to - beat.sub));
  if (beat.kind === "mult" || beat.kind === "answer" || beat.kind === "product") return total;
  return 0;
}

function drawArnau2(scene: SearchScene, t: number, m: Arnau2Model) {
  const { theme } = scene;
  const { beat, frac } = beatAt(scene.schedule, t);
  const done = t >= scene.schedule.answerAt;
  const r = beat.region;
  const reg = m.regions[r]!;
  const W = reg.region.w;
  const searching = ["start", "dequeue", "sweep", "mult", "answer"].includes(beat.kind);
  const L = layoutOf(scene, reg.region, searching);
  const evaluating = beat.kind === "evaluate" || beat.kind === "split" || beat.kind === "intro";
  const progress = beat.kind === "evaluate" ? arnauProgress(reg.evaluations, beat, frac, r) : reg.evaluations.map(() => (evaluating ? -1 : Infinity));
  const styles = arnauStyles(scene, reg.evaluations, progress, searching);
  const columns = separatorsShown(reg.checks, beat, frac, r);

  const total = reg.dequeued.length;
  const doneCount = searching ? dequeuesDone(beat, frac, total) : 0;
  const tally = scene.tally.at(r, reg.region.h * W, (k) => reg.dequeued[k]!, (id) => arnauCells(reg, id).map(([row, col]) => row * W + col), (id) => reg.cost[id]!, doneCount);
  drawRegion(
    scene,
    L,
    reg.region,
    (row, col) => {
      const st = styles.get(`${row},${col}`);
      if (!searching || !st) return st;
      const h = tally.heat[row * W + col]!;
      return { ...st, fill: theme.accent, alpha: h > 0 ? 0.08 + (0.55 * Math.log1p(h)) / Math.log1p(Math.max(1, tally.maxHeat)) : 0, color: theme.muted, bold: false };
    },
    { robots: !searching, columns },
  );
  const answers = m.regions.map((x, i) => (!evaluating && (i < r || (i === r && (beat.kind === "mult" || done))) ? String(x.answer) : undefined));
  drawTabs(scene, L, r, answers);

  const rows = drawSidePanel(scene, "day10-2-arnau.ts · A*, cost = steps + max distance");
  rows.line(`region ${r + 1} / ${m.regions.length} · ${reg.evaluations.length} mazes`, theme.text, 11, true);
  if (evaluating) {
    const i = beat.idx;
    const e = i >= 0 ? reg.evaluations[i] : undefined;
    rows.line(beat.kind === "evaluate" ? "evaluateMaze: BFS from S to the end" : "splitColumns", theme.muted, 10);
    if (e && beat.kind === "evaluate") {
      const p = Math.min(e.checks.length - 1, Math.floor(progress[i]!));
      rows.line(`maze ${i + 1}: step = ${e.levels[levelOfCheck(e, Math.max(0, p))]!.step}`, theme.accent, 12, true);
      rows.line(`last level (${e.step}) numbers nothing: candidates empty`, theme.muted, 10);
    }
    rows.line(`every maze of every region before any search`, theme.muted, 10);
  } else {
    let state = 0;
    let detail: { dequeue: number } | undefined;
    if (beat.kind === "dequeue") detail = { dequeue: beat.sub };
    if (beat.kind === "dequeue" || beat.kind === "sweep") state = reg.dequeued[Math.max(0, Math.min(total - 1, doneCount - 1))]!;
    if (beat.kind === "mult" || done) state = reg.goal;
    const cells = arnauCells(reg, state);
    if (detail) {
      const d = detail.dequeue;
      const phase = Math.floor(clamp((frac - 0.18) / 0.2, -1, 3.999));
      for (let dir = 0; dir <= phase; dir++) {
        const o = reg.outcome[d * 4 + dir]!;
        if (o === NOT_TRIED) continue;
        const child = reg.child[d * 4 + dir]!;
        const to = arnauCells(reg, child);
        const color = o === PUSHED ? theme.accent : o === GOAL ? theme.accent : theme.muted;
        cells.forEach((c, i) => {
          arrow(scene, L, c, to[i]!, color, dir === phase ? 1 : 0.35);
          drawRobot(scene, L, to[i]![0], to[i]![1], color, dir === phase ? 0.9 : 0.3, true);
        });
      }
    }
    for (const [row, col] of cells) drawRobot(scene, L, row, col, theme.accent, 1);
    if (beat.kind === "start") {
      const cost = reg.cost[0]!;
      reg.evaluations.forEach((e, i) => {
        const [row, col] = cells[i]!;
        const v = e.values[1 * e.maze.w + 1]!;
        const [x, y] = cellCenter(L, row, col);
        drawLabel(scene, String(v), x, y - L.cell * 0.85, "center", v === cost ? theme.accent : theme.muted, 10);
      });
    }

    // Side panel: the search.
    const s = reg.steps[state]!;
    const c = reg.cost[state]!;
    const k = Math.max(0, doneCount - 1);
    const qSize = beat.kind === "start" ? 1 : reg.queueSize[k]!;
    const vSize = beat.kind === "start" ? 1 : reg.visitedSize[k]!;
    const keys = beat.kind === "start" ? 1 : reg.keys[k]!;
    rows.line(`candidate: steps ${s} · cost ${c}`, theme.accent, 12, true);
    rows.line(`positions ${list(reg.evaluations.map((e, i) => local(e.maze.w, reg.positions[state * reg.n + i]!)), 4)}`, theme.muted, 10);
    if (detail) {
      const d = detail.dequeue;
      const phase = Math.floor(clamp((frac - 0.18) / 0.2, -1, 3.999));
      for (let dir = 0; dir < 4; dir++) {
        const o = reg.outcome[d * 4 + dir]!;
        if (dir > phase) {
          rows.line(`dir ${dir} ${ARNAU_DIR_NAMES[dir]}`, theme.border, 10);
          continue;
        }
        if (o === NOT_TRIED) {
          rows.line(`dir ${dir} ${ARNAU_DIR_NAMES[dir]}: never tried (returned)`, theme.muted, 10);
          continue;
        }
        const child = reg.child[d * 4 + dir]!;
        const text = o === GOAL ? "steps === cost: return" : o === PUSHED ? "enqueue" : "visited has it, cost as low";
        rows.line(`dir ${dir} ${ARNAU_DIR_NAMES[dir]}: cost ${reg.cost[child]} · ${text}`, o === REJECTED ? theme.muted : theme.accent, 10, dir === phase);
      }
    }
    rows.gap(4);
    rows.line(`dequeued ${fmt(beat.kind === "start" ? 0 : doneCount)}${done || beat.kind === "mult" ? "" : ` / ${fmt(total)}`}`, theme.text, 11, true);
    rows.line(`candidates.size() ${fmt(qSize)} · visited.size ${fmt(vSize)}`, theme.text, 10);
    rows.line(`JSON.stringify keys ${fmt(keys)}`, theme.text, 10);
    rows.line(`robot positions possible: ${fmt(reg.jointSize)}`, theme.muted, 10);
    if (beat.kind === "mult" || done) rows.line(`return nextCandidate.steps → ${reg.answer}`, theme.accent, 11, true);
    rows.gap(2);
    rows.line(`mult = ${fmt(beat.kind === "mult" || done ? m.products[r]! : r > 0 ? m.products[r - 1]! : 1)}`, theme.text, 11, true);
    if (L.chart) {
      const lo = reg.cost[0]!;
      const hi = Math.max(lo, beat.kind === "mult" || done ? reg.answer : c, ...tally.costs.keys());
      drawHistogram(scene, L.chart, `dequeued per cost · answer ${beat.kind === "mult" || done ? reg.answer : "?"}`, tally.costs, lo, hi, beat.kind === "mult" || done ? reg.answer : undefined, beat.kind === "start" ? undefined : c);
    }
  }

  const all = m.regions.reduce((s, x) => s + x.dequeued.length, 0);
  drawHud(scene, [`${m.regions.length} REGIONS`, "EVALUATEMAZE, THEN A* PER REGION", `${fmt(all)} DEQUEUED`, `${fmt(m.regions.reduce((s, x) => s + x.keys.at(-1)!, 0))} JSON KEYS`, "SHADE: DEQUEUED ROBOTS PER CELL"]);
  drawAnswer(scene, t, `solution = ${m.printed}`);
  scene.status(
    done
      ? `Answer: ${m.printed}`
      : evaluating
        ? `${beat.kind === "evaluate" ? "evaluateMaze" : "splitColumns"} · region ${r + 1} / ${m.regions.length}`
        : `region ${r + 1} / ${m.regions.length} · dequeued ${fmt(beat.kind === "start" ? 0 : doneCount)} / ${fmt(total)} · candidates.size() ${fmt(beat.kind === "start" ? 1 : reg.queueSize[Math.max(0, doneCount - 1)]!)} · visited.size ${fmt(beat.kind === "start" ? 1 : reg.visitedSize[Math.max(0, doneCount - 1)]!)}`,
  );
}

function traceArnau2(scene: Scene, t: number, m: Arnau2Model): Trace {
  const code = CODE["2:arnau"];
  const { beat, frac } = beatAt(scene.schedule, t);
  if (t >= scene.schedule.answerAt) return { line: code.log, vars: { solution: m.printed } };
  const reg = m.regions[beat.region]!;
  if (beat.kind === "intro") return frac < 0.5 ? { line: code.trim, vars: {} } : { line: code.split, vars: { "input.length": m.regions.length } };
  if (beat.kind === "split") {
    const k = Math.min(reg.checks.length - 1, Math.floor(frac * 1.15 * reg.checks.length));
    const c = reg.checks[Math.max(0, k)];
    if (frac < 0.1) return { line: code.maps, vars: { "mazeLines.length": reg.region.h, "mazeLines[1].length": reg.region.w } };
    if (!c || frac > 0.9) return { line: code.slice, vars: { "separatedmazes.length": reg.evaluations.length } };
    return { line: c.wall ? code.sepPush : code.sepFind, vars: { i: c.i } };
  }
  if (beat.kind === "evaluate") {
    const progress = arnauProgress(reg.evaluations, beat, frac, beat.region);
    const running = progress.findIndex((p, j) => p >= 0 && p < reg.evaluations[j]!.checks.length);
    const i = beat.idx >= 0 ? beat.idx : running >= 0 ? running : reg.evaluations.length - 1;
    const e = reg.evaluations[i]!;
    const p = Math.min(e.checks.length - 1, Math.max(0, Math.floor(progress[i]!)));
    if (beat.idx >= 0 && frac < 0.06) return { line: beat.idx === 0 && beat.region === 0 ? code.evaluateAll : code.evalStart, vars: { candidates: `[${local(e.maze.w, (e.maze.h - 2) * e.maze.w + e.maze.w - 2)}]` } };
    const c = e.checks[p]!;
    const lv = e.levels[levelOfCheck(e, p)]!;
    if (frac > 0.96) return { line: code.evalWhile, vars: { step: e.step, "candidates.length": 0 } };
    if (!beat.detail) return { line: code.evalWhile, vars: { step: lv.step } };
    if (p === lv.first && progress[i]! - p < 0.5) return { line: code.step, vars: { step: lv.step } };
    if (p % 4 === 0 && progress[i]! - p < 0.3) return { line: code.shift, vars: { step: lv.step, candidate: local(e.maze.w, c.from) } };
    return { line: c.set ? code.set : c.value === -1 ? code.wall : code.fresh, vars: { step: lv.step, candidate: local(e.maze.w, c.from), neighbour: local(e.maze.w, c.to), neighbourValue: c.value } };
  }
  const positions = (state: number) => list(reg.evaluations.map((e, i) => local(e.maze.w, reg.positions[state * reg.n + i]!)), 4);
  if (beat.kind === "start") {
    if (frac < 0.3) return { line: code.visited, vars: { "visited.size": 0 } };
    if (frac < 0.6) return { line: code.evaluation, vars: { positions: positions(0), evaluation: reg.cost[0]! } };
    return { line: code.start, vars: { steps: 0, cost: reg.cost[0]! } };
  }
  if (beat.kind === "dequeue") {
    const d = beat.sub;
    const cand = reg.dequeued[d]!;
    const base = { "candidate.steps": reg.steps[cand]!, "candidate.cost": reg.cost[cand]! };
    if (frac < 0.1) return { line: code.dequeue, vars: { ...base, "candidates.size()": d === 0 ? 0 : reg.queueSize[d - 1]! } };
    if (frac < 0.18) return { line: code.key, vars: { key: `"${positions(cand)}"` } };
    const dir = Math.floor(clamp((frac - 0.18) / 0.2, 0, 3.999));
    const o = reg.outcome[d * 4 + dir]!;
    if (o === NOT_TRIED) return { line: code.ret, vars: { "nextCandidate.steps": reg.steps[reg.goal]! } };
    const child = reg.child[d * 4 + dir]!;
    const sub = ((frac - 0.18) / 0.2) % 1;
    const vars = { dir, "nextCandidate.steps": reg.steps[child]!, "nextCandidate.cost": reg.cost[child]! };
    if (sub < 0.3) return { line: code.next, vars: { dir, positions: positions(child) } };
    if (sub < 0.5) return { line: code.evaluation, vars: { evaluation: reg.cost[child]! - reg.steps[child]! } };
    if (o === GOAL) return { line: sub < 0.75 ? code.goal : code.ret, vars };
    if (sub < 0.65) return { line: code.add, vars };
    if (sub < 0.8) return { line: code.stringify, vars: { positions: positions(child) } };
    return { line: o === PUSHED ? code.enqueue : code.seen, vars: { ...vars, "visited.size": reg.visitedSize[d]! } };
  }
  if (beat.kind === "sweep") {
    const k = Math.min(beat.to - 1, beat.sub + Math.floor(frac * (beat.to - beat.sub)));
    const cand = reg.dequeued[k]!;
    return { line: code.loop, vars: { "candidate.steps": reg.steps[cand]!, "candidate.cost": reg.cost[cand]!, "candidates.size()": reg.queueSize[k]!, "visited.size": reg.visitedSize[k]! } };
  }
  return { line: code.reduce, vars: { "solveMultipleMazes(mazes)": reg.answer, mult: m.products[beat.region]! } };
}

// --- part 2, the reference ----------------------------------------------------------------------------

function refCells(reg: Reference2Region, states: number[]): number[] {
  return states.flatMap((s, i) => reg.machines[i]!.layouts[s]!);
}

function drawReference2(scene: SearchScene, t: number, m: Reference2Model) {
  const { theme } = scene;
  const { beat, frac } = beatAt(scene.schedule, t);
  const done = t >= scene.schedule.answerAt;
  const r = beat.region;
  const reg = m.regions[r]!;
  const W = reg.region.w;
  const searching = ["start", "pop", "popsweep", "product", "answer"].includes(beat.kind);
  const L = layoutOf(scene, reg.region, searching);
  const at = (cell: number): [number, number] => [Math.floor(cell / W), cell % W];

  // What each open cell shows: flood, machine state, single bound.
  const styles = new Map<number, CellStyle>();
  const phase = ["intro", "flood", "machine", "single", "pairs"].indexOf(beat.kind);
  const total = reg.pops.length;
  const doneCount = searching ? dequeuesDone(beat, frac, total) : 0;
  const pops = reg.pops;
  const tally = scene.tally.at(r, reg.region.h * W, (k) => k, (i) => refCells(reg, pops[i]!.states), (i) => pops[i]!.f, doneCount);
  const allFlood = reg.areas.reduce((s, a) => s + a.order.length, 0);
  let floodShown = phase === 1 ? Math.floor(frac * allFlood) : phase === 0 ? 0 : allFlood;
  reg.areas.forEach((area) => {
    const n = Math.min(area.order.length, floodShown);
    floodShown -= n;
    area.order.slice(0, n).forEach((cell) => styles.set(cell, { fill: theme.inkTint, alpha: 0.7 }));
  });
  if (phase >= 2 || searching) {
    const allStates = reg.machines.reduce((s, x) => s + x.size, 0);
    let shown = phase === 2 ? Math.floor(frac * allStates) : allStates;
    const maxBound = Math.max(...reg.singleBounds.map((b) => Math.max(...b)));
    reg.machines.forEach((machine, i) => {
      const n = Math.min(machine.size, shown);
      shown -= n;
      const level = phase === 3 ? frac * (maxBound + 1) : phase === 2 ? -1 : Infinity;
      for (let s = 0; s < n; s++) {
        const d = reg.singleBounds[i]![s]!;
        for (const cell of machine.layouts[s]!) {
          const bounded = d <= level;
          const heat = searching ? tally.heat[cell]! : 0;
          styles.set(cell, {
            fill: searching ? theme.accent : theme.inkTint,
            alpha: searching ? (heat > 0 ? 0.08 + (0.55 * Math.log1p(heat)) / Math.log1p(Math.max(1, tally.maxHeat)) : 0) : 0.7,
            text: bounded ? String(d) : String(s),
            color: bounded ? (phase === 3 && d >= level - 1 ? theme.accent : searching ? theme.muted : theme.text) : theme.muted,
          });
        }
      }
    });
  }
  drawRegion(scene, L, reg.region, (row, col) => styles.get(row * W + col), { robots: !searching });
  const answers = m.regions.map((x, i) => (i < r || (i === r && (beat.kind === "product" || done || (beat.kind === "pop" && beat.sub === total - 1 && frac > 0.5))) ? String(x.answer) : undefined));
  drawTabs(scene, L, r, answers);

  const rows = drawSidePanel(scene, "day10-2-reference.ts · A* with pair bounds");
  rows.line(`region ${r + 1} / ${m.regions.length} · ${reg.machines.length} machines`, theme.text, 11, true);
  rows.line(`sizes ${list(reg.machines.map((x) => x.size), 8)}`, theme.muted, 10);
  if (beat.kind === "intro" || beat.kind === "flood") {
    rows.line("areasWithRobots: stack flood, U D L R", theme.accent, 11, true);
  } else if (beat.kind === "machine") {
    rows.line("buildMachine: states in BFS order", theme.accent, 11, true);
    rows.line("cells show their state number", theme.muted, 10);
  } else if (beat.kind === "single") {
    rows.line("distancesToSheltered: backward BFS", theme.accent, 11, true);
    rows.line("cells show singleBounds (level by level)", theme.muted, 10);
  } else if (beat.kind === "pairs") {
    rows.line(`pairBounds: ${reg.pairBounds.length} tables`, theme.accent, 11, true);
    const entries = reg.pairBounds.reduce((s, p) => s + p.table.length, 0);
    rows.line(`${fmt(entries)} pair entries${reg.skippedPairs ? ` · ${reg.skippedPairs} pairs too big` : ""}`, theme.text, 10);
    rows.line("at the start (states all 0):", theme.muted, 10);
    const singles = reg.singleBounds.map((b) => b[0]!);
    rows.line(`singles ${list(singles, 8)} → max ${Math.max(...singles)}`, theme.text, 10);
    const shown = Math.ceil(frac * reg.pairBounds.length);
    let best = -1;
    reg.pairBounds.slice(0, shown).forEach((p) => {
      const v = p.table[0]!;
      best = Math.max(best, v);
      if (rows.room() > 30) rows.line(`pair ${p.i},${p.j}: ${v}${v > Math.max(...singles) ? " ▲" : ""}`, v > Math.max(...singles) ? theme.accent : theme.muted, 10);
    });
  } else {
    // The search.
    let states: number[] = reg.machines.map(() => 0);
    let pop = undefined as (typeof pops)[number] | undefined;
    if (beat.kind === "pop") pop = pops[beat.sub];
    if (beat.kind === "popsweep") pop = pops[Math.max(0, doneCount - 1)];
    if (beat.kind === "product" || done) pop = pops[total - 1];
    if (pop) states = pop.states;
    const cells = refCells(reg, states);
    if (beat.kind === "pop" && pop?.moves) {
      const ph = Math.floor(clamp((frac - 0.2) / 0.2, -1, 3.999));
      for (let d = 0; d <= ph; d++) {
        const mv = pop.moves[d]!;
        const to = refCells(reg, mv.states);
        const color = mv.outcome === QUEUED ? theme.accent : theme.muted;
        cells.forEach((c, i) => {
          arrow(scene, L, at(c), at(to[i]!), color, d === ph ? 1 : 0.35);
          drawRobot(scene, L, ...at(to[i]!), color, d === ph ? 0.9 : 0.3, true);
        });
      }
    }
    for (const c of cells) drawRobot(scene, L, ...at(c), theme.accent, 1);
    const steps = pop?.steps ?? 0;
    const f = pop?.f ?? reg.startBound;
    const bound = referenceBound(reg, states);
    rows.line(`states ${list(states, 8)}`, theme.muted, 10);
    rows.line(`steps ${steps} · f ${f} · lowerBound ${bound}`, theme.accent, 12, true);
    if (beat.kind === "pop" && pop) {
      if (pop.stale) rows.line("bestSteps has fewer steps: continue", theme.muted, 10);
      else if (pop.sheltered) rows.line(`every machine sheltered: return ${pop.steps}`, theme.accent, 11, true);
      else if (pop.moves) {
        const ph = Math.floor(clamp((frac - 0.2) / 0.2, -1, 3.999));
        pop.moves.forEach((mv, d) => {
          const name = REFERENCE_DIR_NAMES[d];
          if (d > ph) return rows.line(`${name}`, theme.border, 10);
          const text = mv.outcome === SKIP_BEST ? "bestSteps ≤ steps + 1: skip" : mv.outcome === QUEUED ? `bound ${mv.bound} → bucket ${steps + 1 + mv.bound}` : "bound Infinity: skip";
          rows.line(`${name}: ${text}`, mv.outcome === QUEUED ? theme.accent : theme.muted, 10, d === ph);
        });
      }
    }
    rows.gap(4);
    const k = Math.max(0, doneCount - 1);
    rows.line(`pops ${fmt(beat.kind === "start" ? 0 : doneCount)}${beat.kind === "product" || done ? "" : ` / ${fmt(total)}`}`, theme.text, 11, true);
    rows.line(`waiting in buckets ${fmt(beat.kind === "start" ? 1 : pops[k]!.waiting)} · bestSteps.size ${fmt(beat.kind === "start" ? 1 : pops[k]!.known)}`, theme.text, 10);
    rows.line(`stale pops ${pops.slice(0, doneCount).filter((p) => p.stale).length}`, theme.muted, 10);
    if (beat.kind === "product" || done) {
      rows.gap(4);
      const n = Math.min(m.regions.length, Math.floor((done ? 1 : frac) * (m.regions.length + 1)));
      rows.line(`product = ${(n > 0 ? m.products[n - 1]! : 1n).toString()}n`, theme.accent, 12, true);
    }
    if (L.chart) {
      const lo = reg.startBound;
      const hi = Math.max(lo, f, ...tally.costs.keys());
      const known = beat.kind === "product" || done || (beat.kind === "pop" && pop?.sheltered && frac > 0.5);
      drawHistogram(scene, L.chart, `popped per f · answer ${known ? reg.answer : "?"}`, tally.costs, lo, hi, known ? reg.answer : undefined, beat.kind === "start" ? undefined : f);
    }
  }

  const all = m.regions.reduce((s, x) => s + x.pops.length, 0);
  drawHud(scene, [`${m.regions.length} REGIONS`, "MACHINES, SINGLE + PAIR BOUNDS, A* BUCKETS", `${fmt(all)} POPS`, "SHADE: POPPED ROBOTS PER CELL"]);
  drawAnswer(scene, t, m.printed);
  scene.status(
    done
      ? `Answer: ${m.printed}`
      : beat.kind === "product"
        ? `product of ${m.regions.length} answers`
        : `region ${r + 1} / ${m.regions.length} · ${searching ? `pops ${fmt(beat.kind === "start" ? 0 : doneCount)} / ${fmt(total)}` : beat.kind === "pairs" ? `pairBounds ${reg.pairBounds.length}` : beat.kind === "single" ? "singleBounds" : beat.kind === "machine" ? "buildMachine" : "areasWithRobots"}`,
  );
}

function traceReference2(scene: Scene, t: number, m: Reference2Model): Trace {
  const code = CODE["2:reference"];
  const { beat, frac } = beatAt(scene.schedule, t);
  if (t >= scene.schedule.answerAt) return { line: code.log, vars: { product: `${m.printed}n` } };
  if (beat.kind === "intro") return { line: code.split, vars: { blocks: m.regions.length } };
  if (beat.kind === "product") {
    const k = Math.min(m.regions.length, Math.floor(frac * (m.regions.length + 1)));
    return { line: code.reduce, vars: { count: k > 0 ? `${m.regions[k - 1]!.answer}n` : "-", product: `${(k > 0 ? m.products[k - 1]! : 1n).toString()}n` } };
  }
  const reg = m.regions[beat.region]!;
  if (beat.kind === "flood") {
    if (frac < 0.08) return { line: code.region, vars: { "grid.length": reg.region.h, width: reg.region.w } };
    if (frac < 0.16) return { line: code.machines, vars: { width: reg.region.w } };
    if (frac < 0.24) return { line: code.scan, vars: { cell: reg.areas[0]!.robots[0]! } };
    if (frac < 0.9) return { line: code.flood, vars: { "robotsByArea.length": Math.floor(((frac - 0.2) / 0.7) * reg.areas.length) } };
    return { line: code.areaPush, vars: { "robotsByArea.length": reg.areas.length } };
  }
  if (beat.kind === "machine") {
    const i = Math.min(reg.machines.length - 1, Math.floor(frac * reg.machines.length));
    return { line: frac < 0.5 ? code.broadcast : code.layout, vars: { machine: i, "layouts.length": reg.machines[i]!.size } };
  }
  if (beat.kind === "single") return { line: frac < 0.15 ? code.singles : code.single, vars: { "singleBounds.length": reg.machines.length } };
  if (beat.kind === "pairs") {
    const k = Math.min(reg.pairBounds.length - 1, Math.floor(frac * reg.pairBounds.length));
    const p = reg.pairBounds[k];
    return { line: frac < 0.5 ? code.pairs : code.pair, vars: p ? { i: p.i, j: p.j, "table.length": p.table.length } : {} };
  }
  if (beat.kind === "start") return { line: code.startBucket, vars: { "lowerBound(start)": reg.startBound, steps: 0 } };
  if (beat.kind === "popsweep") {
    const k = Math.min(beat.to - 1, beat.sub + Math.floor(frac * (beat.to - beat.sub)));
    const p = reg.pops[k]!;
    return { line: p.stale ? code.stale : code.pop, vars: { f: p.f, steps: p.steps, states: list(p.states, 6) } };
  }
  const p = reg.pops[beat.sub]!;
  const base = { f: p.f, steps: p.steps, states: list(p.states, 6) };
  if (frac < 0.1) return { line: code.pop, vars: base };
  if (p.stale) return { line: code.stale, vars: base };
  if (frac < 0.2 || p.sheltered) return { line: code.done, vars: base };
  const d = Math.floor(clamp((frac - 0.2) / 0.2, 0, 3.999));
  const mv = p.moves![d]!;
  const sub = ((frac - 0.2) / 0.2) % 1;
  const vars = { direction: d, nextStates: list(mv.states, 6), steps: p.steps };
  if (sub < 0.3) return { line: code.next, vars };
  if (mv.outcome === SKIP_BEST) return { line: code.best, vars };
  if (sub < 0.55) return { line: code.bound, vars: { ...vars, bound: mv.bound } };
  if (mv.outcome !== QUEUED) return { line: code.inf, vars: { bound: "Infinity" } };
  if (sub < 0.7 && reg.pairBounds.length > 0) return { line: code.pairTerm, vars: { bound: mv.bound } };
  return { line: code.push, vars: { bound: mv.bound, bucket: p.steps + 1 + mv.bound } };
}

// --- sound and chapters ---------------------------------------------------------------------------------

function soundCues(scene: Scene): SoundCue[] {
  const { schedule } = scene;
  const cues: SoundCue[] = [];
  let pops = 0;
  for (const beat of schedule.beats) {
    switch (beat.kind) {
      case "split":
        cues.push({ at: beat.start + beat.dur * 0.5, sound: "tick", gain: 0.25, pitch: scaleStep(beat.region % 5) });
        break;
      case "level":
      case "evaluate":
      case "areas":
      case "bfs":
      case "flood":
      case "machine":
      case "single":
        if (pops++ < 400) cues.push({ at: beat.start + beat.dur * 0.1, sound: "pop", gain: 0.18, pitch: scaleStep(pops % 5) });
        break;
      case "maze":
        cues.push({ at: beat.start, sound: "whoosh", gain: 0.12 });
        break;
      case "ret":
      case "assign":
        cues.push({ at: beat.start + beat.dur * 0.4, sound: "coin", gain: 0.4, pitch: scaleStep(2 + (beat.idx % 4)) });
        break;
      case "pairs":
        cues.push({ at: beat.start, sound: "riser", gain: 0.15, duration: beat.dur * 0.9 });
        break;
      case "dequeue":
      case "pop":
        for (let d = 0; d < 4; d++) cues.push({ at: beat.start + beat.dur * (0.2 + 0.2 * d), sound: "tick", gain: 0.25, pitch: scaleStep(d + 1) });
        break;
      case "sweep":
      case "popsweep":
        cues.push({ at: beat.start, sound: "whoosh", gain: 0.18 });
        cues.push({ at: beat.start, sound: "riser", gain: 0.12, duration: beat.dur });
        break;
      case "mult":
        cues.push({ at: beat.start + beat.dur * 0.3, sound: "coin", gain: 0.55, pitch: scaleStep(4 + (beat.region % 4)) });
        break;
      case "product":
        cues.push({ at: beat.start, sound: "ding", gain: 0.4, pitch: scaleStep(2) });
        break;
      default:
        break;
    }
  }
  cues.push({ at: schedule.answerAt, sound: "boom" });
  cues.push({ at: schedule.answerAt, sound: "jackpot", gain: 0.9 });
  return cues.sort((a, b) => a.at - b.at);
}

function chapters(schedule: Schedule): Chapter[] {
  return schedule.beats.filter((b) => b.chapter).map((b) => ({ label: b.chapter!, start: b.start }));
}

// --- entry point -----------------------------------------------------------------------------------------

function inputLabel(text: string): string {
  const regions = text.split("\n\n");
  const mazes = regions.reduce((s, block) => s + (block.split("\n")[1]?.match(/@/g)?.length ?? 0), 0);
  return `${regions.length} regions · ${mazes} robots`;
}

export default defineVisualization({
  options: [
    {
      id: "version",
      label: "Input",
      choices: [
        { value: "small", label: `Sample · ${inputLabel(sample)}` },
        { value: "full", label: (input) => `${input.name} · ${inputLabel(input.text)}`, needsInput: true },
      ],
    },
  ],

  run({ canvas, ctx, width, height, input, part, variant, options, play, status, onResize, onThemeChange }) {
    const detail = options.version !== "full";
    const text = detail ? sample : input;
    let model: Day10Model;
    try {
      model = solve(text, part, variant);
    } catch (error) {
      status(error instanceof Error ? error.message : "This input isn't rows of mazes");
      return;
    }
    const schedule =
      model.kind === "arnau1"
        ? scheduleArnau1(model, detail)
        : model.kind === "reference1"
          ? scheduleReference1(model, detail)
          : model.kind === "arnau2"
            ? scheduleArnau2(model, detail)
            : scheduleReference2(model, detail);
    const regions = model.regions.map((r) => r.region);
    const scene: SearchScene = { ctx, theme: readTheme(canvas), width, height, part, model, regions, schedule, status, tally: new Tally(), ...frameOf(width, height, regions, part) };
    onResize((s) => Object.assign(scene, { width: s.width, height: s.height, slot: undefined }, frameOf(s.width, s.height, regions, part)));
    onThemeChange(() => (scene.theme = readTheme(canvas)));
    const draw = (t: number) => {
      ctx.clearRect(0, 0, scene.width, scene.height);
      if (model.kind === "arnau1") drawArnau1(scene, t, model);
      else if (model.kind === "reference1") drawReference1(scene, t, model);
      else if (model.kind === "arnau2") drawArnau2(scene, t, model);
      else drawReference2(scene, t, model);
    };
    const trace = (t: number): Trace =>
      model.kind === "arnau1"
        ? traceArnau1(scene, t, model)
        : model.kind === "reference1"
          ? traceReference1(scene, t, model)
          : model.kind === "arnau2"
            ? traceArnau2(scene, t, model)
            : traceReference2(scene, t, model);
    play({ duration: schedule.duration, draw, autoSpeed: autoSpeedOf(schedule), chapters: chapters(schedule), trace, cues: soundCues(scene) });
  },
});
