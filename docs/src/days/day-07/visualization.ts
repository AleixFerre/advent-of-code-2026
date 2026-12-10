/**
 * Day 7, replayed as each file runs it.
 *
 * On the left, the map: every location that can be worked out, at its real
 * coordinates, as a faint ring (the drawing knows where they are; the code
 * doesn't yet). A location fills in when the code holds its point, with the
 * points it came from: an arrow from an offset's base, a dashed line between
 * a between's two ends (the point is its middle). On the right, what the code
 * holds while it works, in its own names:
 *
 * - Aleix's reads each line into `locations` (a list of actions per name,
 *   nothing worked out), then `resolveRecipe` digs down from SHOVEL: the panel
 *   is its call stack, each call on its action `k` of `n`, and the map draws the
 *   stack as a dashed path through the names being resolved. It keeps nothing,
 *   so a name used twice is resolved (and drawn) twice, and an action that
 *   comes back `null` makes it try the next one.
 * - Arnau's reads each line into `positions` (an `Instruction` per name): the
 *   "at" points are known from the start (rings) and `found`. `getPosition`
 *   digs down like Aleix's, but a between runs its second name first, each
 *   result is stored and `found`, and an empty `posF` prints MECORRO! and gives
 *   (0,0), drawn off the map.
 * - The reference learns every "at" point while it reads (they appear at
 *   once), every other line `wait`s on its names, and then it walks
 *   `newlyKnown` in order: each name wakes the rules waiting on it, and a rule
 *   whose names are all known teaches its target. It fills the map bottom-up,
 *   SHOVEL's tree or not, until SHOVEL is known.
 *
 * On the samples every step is a beat of its own; on a random input the reading
 * is swept in one go and, after the first few steps, so is the rest, with the
 * auto speed taking over. Everything is drawn from the timeline position alone,
 * so it can be scrubbed. Blueprint style, as the other days.
 *
 * Sounds: a tick per line read or call, a coin per point worked out (higher
 * closer to SHOVEL), a lock per dead end, a pop per rule woken while sweeping,
 * and a bass drop and a jackpot on the answer.
 */
import { scaleStep, type SoundCue } from "../../domain/sound";
import { defineVisualization, type Chapter, type Trace } from "../../domain/visualization";
import {
  GOAL,
  printed,
  solve,
  type AleixModel,
  type AleixStep,
  type ArnauModel,
  type ArnauStep,
  type Day7Model,
  type Def,
  type Doc,
  type Placed,
  type Point,
  type PosFn,
  type ReferenceModel,
  type ReferenceStep,
} from "./model";
import sample from "./sample.txt?raw";
import sampleEdge from "./sample-edge.txt?raw";

const PAD = 16;
const HUD_Y = 20;
const TOP = 40;

// Timing, in timeline seconds at 1×.
const INTRO = 0.6;
const OUTRO = 2.6;
/** Resolve steps shown one by one on a random input before the sweep. */
const DETAIL_STEPS = 10;
/** Real seconds the run takes to slow down by a factor of e before the answer. */
const BRAKE = 1 / Math.log(256);

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const ease = (p: number) => (p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2);
const fmt = (n: number) => n.toLocaleString("en-US");
const num = (v: number) => (Number.isInteger(v) ? String(v) : String(Math.round(v * 100) / 100));
const xy = (p: Point | null | undefined) => (p ? `${num(p[0])},${num(p[1])}` : String(p));
/** The text after " is ": the recipe as written. */
const recipe = (doc: Doc, def: Def) => doc.lines[def.line]!.split(" is ")[1] ?? "";

// --- the code lines the trace points at ------------------------------------------

/** The lines of each file the trace highlights, each found exactly once in it. By variant ("" is Aleix's). */
export const CODE = {
  "": {
    readNew: "locations.set(key, [parseAction(unparsedAction, locations)]);",
    readAppend: "locations.set(key, [...current, parseAction(unparsedAction, locations)]);",
    top: "console.log(idToFind, resolveRecipe(locations.get(idToFind)!));",
    loop: "for (const action of actions) {",
    run: "const res = action();",
    found: "if (res) return res;",
    none: "  return null;",
    atSplit: ".split(' ')[1]",
    atValue: ".map(p => Number(p)) as Point;",
    lookup1: "const pointRecipe1 = locations.get(pointId1);",
    missing2: "if (!pointRecipe1 || !pointRecipe2) return null;",
    point1: "const point1 = resolveRecipe(pointRecipe1);",
    point2: "const point2 = resolveRecipe(pointRecipe2);",
    null2: "if (!point1 || !point2) return null;",
    half: "point2[0] + (point1[0] - point2[0]) / 2,",
    lookupTo: "const pointToRecipe = locations.get(to);",
    missingTo: "if (!pointToRecipe) return null;",
    pointTo: "const pointTo = resolveRecipe(pointToRecipe);",
    nullTo: "if (!pointTo) return null;",
    sum: "return [pointTo[0] + distance[0], pointTo[1] + distance[1]] as Point;",
  },
  arnau: {
    readAt: "addPosition(aux[0],posAt(Position.fromString(aux[3])),true);",
    readFrom: "const insB = addPosition(aux[0],posFrom(insA.getPosition,pos));",
    fillFrom: "const insA = fillIfEmpty(aux[4]);",
    readBetween: "const insE = addPosition(aux[0],posBetween(insD.getPosition,insC.getPosition));",
    fillC: "const insC = fillIfEmpty(aux[3]);",
    fillD: "const insD = fillIfEmpty(aux[5]);",
    filled: "if(!aux) positions.set(name,new Instruction([]));",
    new: "if(!aux)positions.set(name,new Instruction([posF],found));",
    found: "aux.posF=[posF];",
    ignored: "else if (aux.found) return positions.get(name)!;",
    push: "else aux.posF.push(posF);",
    top: 'console.log(positions.get("SHOVEL")!.getPosition().toString());',
    get: "getPosition = ():Position=>{",
    cached: "if(this.found) return this.posF[0]();",
    mecorro: 'if(this.posF.length<=0){console.log("MECORRO!");return new Position(0,0);}',
    shift: "const auxF = this.posF.shift();",
    pushBack: "this.posF.push(auxF!);",
    run: "const aux = auxF!();",
    from: "const posFrom = (pos: PosFn,dis: Position): PosFn => () => pos().add(dis);",
    between: "return (posA().add(posB())).divide(2);}",
    store: "this.posF = [posAt(aux)];",
    setFound: "this.found = true;",
    ret: "return aux;",
  },
  reference: {
    learnAt: "learn(target, cursor.point());",
    seen: "if (known.has(name)) return;",
    learned: "newlyKnown.push(name);",
    waitFirst: "wait(rule, rule.first);",
    waitSecond: "wait(rule, rule.second);",
    waitFrom: "wait(rule, rule.from);",
    walk: "for (let i = 0; i < newlyKnown.length && !known.has(goalName); i++) {",
    rules: "for (const rule of waitingOn.get(newlyKnown[i]) ?? []) {",
    apply: "const point = apply(rule, known);",
    offset: "return base && { x: base.x + rule.dx, y: base.y + rule.dy };",
    between: "return first && second && { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 };",
    learn: "if (point) learn(rule.target, point);",
    end: "const point = known.get(goalName);",
    print: "console.log(`${x},${y}`);",
  },
} as const;

// --- schedule ------------------------------------------------------------------

interface Beat {
  /** The model step, or -1 for the intro and the answer. */
  step: number;
  start: number;
  dur: number;
  detail: boolean;
  speed: number;
}

interface Schedule {
  beats: Beat[];
  starts: Float64Array;
  /** The first beat of the resolving (after the reading). */
  resolveAt: number;
  answerAt: number;
  duration: number;
  /** Chapters: where the reading, the resolving and the answer start, plus SHOVEL's own branches. */
  chapters: Chapter[];
}

type AnyStep = AleixStep | ArnauStep | ReferenceStep;

/** How long a step lasts on a sample, by its op. */
const DETAIL_DUR: Record<string, number> = {
  read: 0.55,
  call: 0.5,
  get: 0.5,
  try: 0.75,
  missing: 0.9,
  null: 0.9,
  value: 0.75,
  return: 0.45,
  cached: 0.6,
  mecorro: 1.2,
  shift: 0.75,
  store: 0.6,
  wake: 0.7,
  apply: 0.85,
};

function createSchedule(model: Day7Model, small: boolean, branches: { step: number; label: string }[]): Schedule {
  const beats: Beat[] = [];
  let t = 0;
  const add = (step: number, dur: number, detail: boolean, speed: number) => {
    beats.push({ step, start: t, dur, detail, speed });
    t += dur;
  };
  add(-1, INTRO, true, 1);
  const steps: AnyStep[] = model.steps;
  const reads = steps.filter((s) => s.op === "read").length;
  let resolveAt = t;
  let swept = 0;
  let detailed = 0;
  steps.forEach((s, i) => {
    if (s.op === "read") {
      if (small) add(i, DETAIL_DUR.read!, true, 1);
      else add(i, 4 / reads, false, 2);
      return;
    }
    if (i === reads) resolveAt = t;
    if (small || detailed < DETAIL_STEPS) {
      detailed++;
      add(i, DETAIL_DUR[s.op] ?? 0.6, true, 1);
    } else {
      add(i, 0.25, false, Math.min(48, 1 + (swept++ / 12) ** 2));
    }
  });
  if (reads === steps.length) resolveAt = t;
  const answerAt = t;
  add(-1, OUTRO, true, 1);
  const starts = Float64Array.from(beats.map((b) => b.start));
  const startOf = (step: number) => beats.find((b) => b.step === step)?.start ?? resolveAt;
  const resolveLabel = model.kind === "aleix" ? "resolveRecipe" : model.kind === "arnau" ? "getPosition" : "newlyKnown";
  // Chapters by playback time at auto speed (what the seek bar measures), so each is wide enough for its label.
  const real = new Float64Array(beats.length + 1);
  beats.forEach((b, i) => (real[i + 1] = real[i]! + b.dur / b.speed));
  const realAt = (time: number) => real[Math.max(0, beats.findIndex((b) => b.start >= time))]!;
  const total = real[beats.length]!;
  const narrow = (cs: Chapter[]) => cs.some((c, i) => i + 1 < cs.length && realAt(cs[i + 1]!.start) - realAt(c.start) < total * 0.08);
  // SHOVEL's branches, the first from the start of the resolving (its first steps are SHOVEL's own call);
  // one chapter for all of it when a branch would be too narrow for its label.
  let chapters: Chapter[] = [{ label: "Read", start: 0 }, ...branches.map((b, i) => ({ label: b.label, start: i === 0 ? resolveAt : startOf(b.step) })), { label: "Answer", start: answerAt }];
  if (branches.length === 0 || narrow(chapters.slice(1))) chapters = [{ label: "Read", start: 0 }, { label: resolveLabel, start: resolveAt }, { label: "Answer", start: answerAt }];
  return { beats, starts, resolveAt, answerAt, duration: t, chapters };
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

// --- what the code holds after each step ------------------------------------------------

/** A point on the map, from the step that worked it out on. */
interface Mark extends Placed {
  step: number;
  /** Times this name was worked out so far (Aleix's resolves a shared name again). */
  nth: number;
  /** Arnau's "at" points: known from reading (a ring) until `getPosition` returns one. */
  ring?: boolean;
}

interface Replay {
  marks: Mark[];
  /** `marksUpTo[i]`: how many marks steps 0..i made. */
  marksUpTo: Int32Array;
  /** Running counters after each step, by name. */
  counters: Record<string, Int32Array>;
  /** SHOVEL's depth for each name in its tree (for the sound's pitch). */
  depth: Map<string, number>;
}

function createReplay(doc: Doc, model: Day7Model): Replay {
  const steps: AnyStep[] = model.steps;
  const marks: Mark[] = [];
  const marksUpTo = new Int32Array(steps.length);
  const times = new Map<string, number>();
  const counterNames =
    model.kind === "aleix" ? ["calls", "actions", "nulls"] : model.kind === "arnau" ? ["calls", "cached", "mecorro", "found"] : ["applied", "learned"];
  const counters: Record<string, Int32Array> = Object.fromEntries(counterNames.map((c) => [c, new Int32Array(steps.length)]));
  const run: Record<string, number> = Object.fromEntries(counterNames.map((c) => [c, 0]));
  steps.forEach((s, i) => {
    let placed: Placed | undefined = s.placed;
    let ring = false;
    if (model.kind === "arnau") {
      const a = s as ArnauStep;
      // Arnau's "at" points exist from the reading on; using one fills it.
      if (a.op === "read" && a.def!.kind === "at" && (a.effect === "new" || a.effect === "found")) {
        placed = { name: a.name, point: a.def!.at!, def: a.def!, from: [] };
        ring = true;
      }
      if (a.op === "cached" && a.fn?.kind === "at" && !a.fn.stored) placed = { name: a.name, point: a.point!, def: a.def!, from: [] };
      if (a.op === "get") run.calls!++;
      if (a.op === "cached") run.cached!++;
      if (a.op === "mecorro") run.mecorro!++;
      if (a.op === "store") run.found!++;
    } else if (model.kind === "aleix") {
      const a = s as AleixStep;
      if (a.op === "call") run.calls!++;
      if (a.op === "try") run.actions!++;
      if (a.op === "missing" || a.op === "null") run.nulls!++;
    } else {
      const r = s as ReferenceStep;
      if (r.op === "apply") run.applied!++;
      if (r.op === "apply" && r.placed) run.learned!++;
    }
    if (placed) {
      const nth = ring ? 0 : (times.get(placed.name) ?? 0) + 1;
      if (!ring) times.set(placed.name, nth);
      marks.push({ ...placed, step: i, nth, ring });
    }
    marksUpTo[i] = marks.length;
    for (const c of counterNames) counters[c]![i] = run[c]!;
  });
  const depth = new Map<string, number>();
  const walk = (name: string, d: number, seen: Set<string>) => {
    if (seen.has(name) || !doc.truth.has(name)) return;
    seen.add(name);
    if (!depth.has(name) || depth.get(name)! > d) depth.set(name, d);
    const def = doc.byName.get(name)?.find((x) => x.refs.every((r) => doc.truth.has(r)));
    for (const r of def?.refs ?? []) walk(r, d + 1, seen);
    seen.delete(name);
  };
  walk(GOAL, 0, new Set());
  return { marks, marksUpTo, counters, depth };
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
  map: Rect;
  side: Rect;
}

function frameOf(width: number, height: number): Frame {
  if (width < 640) {
    const sideH = Math.min(260, height * 0.45);
    return { map: { x: PAD, y: TOP, w: width - 2 * PAD, h: height - TOP - sideH - 2 * PAD }, side: { x: PAD, y: height - PAD - sideH, w: width - 2 * PAD, h: sideH } };
  }
  const sideW = clamp(width * 0.36, 250, 380);
  return { map: { x: PAD, y: TOP, w: width - sideW - 3 * PAD, h: height - TOP - PAD }, side: { x: width - PAD - sideW, y: TOP, w: sideW, h: height - TOP - PAD } };
}

interface Scene extends Frame {
  ctx: CanvasRenderingContext2D;
  theme: Theme;
  width: number;
  height: number;
  variant: string;
  small: boolean;
  doc: Doc;
  model: Day7Model;
  schedule: Schedule;
  replay: Replay;
  /** The map's extent, in input coordinates. */
  bounds: { x0: number; y0: number; x1: number; y1: number };
  status(text: string): void;
}

/** Map geometry: where a point of the input lands on the canvas, and whether it is on the map. */
function geo(scene: Scene) {
  const { map, bounds } = scene;
  const inner = { x: map.x + 18, y: map.y + 18, w: map.w - 36, h: map.h - 36 };
  const spanX = bounds.x1 - bounds.x0;
  const spanY = bounds.y1 - bounds.y0;
  const scale = Math.min(inner.w / spanX, inner.h / spanY);
  const ox = inner.x + (inner.w - spanX * scale) / 2;
  const oy = inner.y + (inner.h - spanY * scale) / 2;
  const raw = (p: Point) => [ox + (p[0] - bounds.x0) * scale, oy + (p[1] - bounds.y0) * scale] as const;
  const inside = (p: Point) => {
    const [x, y] = raw(p);
    return x >= map.x + 4 && x <= map.x + map.w - 4 && y >= map.y + 4 && y <= map.y + map.h - 4;
  };
  /** On the map, or pinned to its edge when the point is off it. */
  const at = (p: Point) => {
    const [x, y] = raw(p);
    return [clamp(x, map.x + 8, map.x + map.w - 8), clamp(y, map.y + 8, map.y + map.h - 8)] as const;
  };
  return { scale, at, inside, ox, oy };
}

// --- drawing helpers ------------------------------------------------------------------

function drawLabel(scene: Scene, text: string, x: number, y: number, align: "left" | "right" | "center", color: string, size = 10, within?: Rect) {
  const { ctx, theme } = scene;
  ctx.font = `${size}px ${theme.font}`;
  const w = ctx.measureText(text).width + 8;
  const h = size + 5;
  const lo = within ? within.x + 2 : 2;
  const hi = within ? within.x + within.w - 2 : scene.width - 2;
  const left = clamp(align === "left" ? x : align === "right" ? x - w : x - w / 2, lo, Math.max(lo, hi - w));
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
  get left() {
    return this.scene.side.y + this.scene.side.h - 10 - this.y;
  }
  line(text: string, color = this.scene.theme.text, size = 11, bold = false, highlight = false, right?: string) {
    const { ctx, theme, side } = this.scene;
    if (this.y > side.y + side.h - 10) return;
    if (highlight) {
      ctx.fillStyle = theme.inkTint;
      ctx.fillRect(side.x + 4, this.y - (size + 6) / 2, side.w - 8, size + 6);
    }
    ctx.font = `${bold ? "700 " : ""}${size}px ${theme.font}`;
    ctx.textBaseline = "middle";
    let max = side.w - 24;
    if (right) {
      ctx.font = `${size - 1}px ${theme.font}`;
      const rw = ctx.measureText(right).width;
      ctx.fillStyle = highlight ? theme.accent : theme.muted;
      ctx.textAlign = "right";
      ctx.fillText(right, side.x + side.w - 12, this.y);
      max -= rw + 10;
      ctx.font = `${bold ? "700 " : ""}${size}px ${theme.font}`;
    }
    ctx.fillStyle = color;
    ctx.textAlign = "left";
    let shown = text;
    while (shown.length > 4 && ctx.measureText(shown).width > max) shown = shown.slice(0, -2);
    if (shown !== text) shown = `${shown.slice(0, -1)}…`;
    ctx.fillText(shown, this.x, this.y);
    this.y += size + 7;
  }
  gap(h = 6) {
    this.y += h;
  }
}

function drawSidePanel(scene: Scene, title: string): Rows {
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

/** A tidy grid step for the map: about 8 divisions. */
function gridStep(span: number): number {
  const raw = span / 8;
  const pow = 10 ** Math.floor(Math.log10(raw));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * pow >= raw) return m * pow;
  return 10 * pow;
}

function drawMapFrame(scene: Scene) {
  const { ctx, theme, map, bounds } = scene;
  const g = geo(scene);
  ctx.strokeStyle = theme.border;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(map.x, map.y, map.w, map.h, 8);
  ctx.stroke();
  // Dotted grid on round coordinates, with a few labels on the edges.
  const step = gridStep(Math.max(bounds.x1 - bounds.x0, bounds.y1 - bounds.y0));
  const toX = (px: number) => bounds.x0 + (px - g.ox) / g.scale;
  const toY = (py: number) => bounds.y0 + (py - g.oy) / g.scale;
  const xs: number[] = [];
  const ys: number[] = [];
  for (let x = Math.ceil(toX(map.x + 6) / step) * step; x <= toX(map.x + map.w - 6); x += step) xs.push(x);
  for (let y = Math.ceil(toY(map.y + 6) / step) * step; y <= toY(map.y + map.h - 6); y += step) ys.push(y);
  ctx.fillStyle = theme.gridDot;
  const dot = Math.max(4, (step * g.scale) / 10);
  for (const x of xs) {
    for (const y of ys) {
      const [px, py] = g.at([x, y]);
      ctx.fillRect(px - 1, py - 1, 2, 2);
    }
    // Finer dots along the grid lines.
    const [px] = g.at([x, bounds.y0]);
    for (let py = map.y + 6; py < map.y + map.h - 6; py += dot) ctx.fillRect(px - 0.5, py - 0.5, 1, 1);
  }
  for (const y of ys) {
    const [, py] = g.at([bounds.x0, y]);
    for (let px = map.x + 6; px < map.x + map.w - 6; px += dot) ctx.fillRect(px - 0.5, py - 0.5, 1, 1);
  }
  ctx.font = `9px ${theme.font}`;
  ctx.fillStyle = theme.muted;
  ctx.textBaseline = "bottom";
  ctx.textAlign = "center";
  xs.forEach((x, i) => {
    if (i % 2) return;
    const [px] = g.at([x, bounds.y0]);
    ctx.fillText(fmt(x), px, map.y + map.h - 3);
  });
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ys.forEach((y, i) => {
    if (i % 2) return;
    const [, py] = g.at([bounds.x0, y]);
    ctx.fillText(fmt(y), map.x + 4, py);
  });
}

function drawArrow(scene: Scene, from: readonly [number, number], to: readonly [number, number], color: string, width: number) {
  const { ctx } = scene;
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const len = Math.hypot(dx, dy);
  if (len < 1) return;
  const ux = dx / len;
  const uy = dy / len;
  const head = Math.min(6, len * 0.4);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(from[0], from[1]);
  ctx.lineTo(to[0] - ux * head, to[1] - uy * head);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(to[0], to[1]);
  ctx.lineTo(to[0] - ux * head - uy * head * 0.5, to[1] - uy * head + ux * head * 0.5);
  ctx.lineTo(to[0] - ux * head + uy * head * 0.5, to[1] - uy * head - ux * head * 0.5);
  ctx.closePath();
  ctx.fill();
}

const radius = (scene: Scene) => (scene.small ? 5 : 3);

/** The ghosts: every location that can be worked out, where it really is. */
function drawGhosts(scene: Scene) {
  const { ctx, theme, doc } = scene;
  const g = geo(scene);
  const r = radius(scene);
  ctx.strokeStyle = theme.muted;
  ctx.globalAlpha = 0.45;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (const p of doc.truth.values()) {
    const [x, y] = g.at(p);
    ctx.moveTo(x + r, y);
    ctx.arc(x, y, r, 0, Math.PI * 2);
  }
  ctx.stroke();
  ctx.globalAlpha = 1;
  const shovel = doc.truth.get(GOAL);
  if (shovel) {
    const [x, y] = g.at(shovel);
    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = 1;
    ctx.setLineDash([2, 2]);
    ctx.beginPath();
    ctx.moveTo(x, y - r - 5);
    ctx.lineTo(x + r + 5, y);
    ctx.lineTo(x, y + r + 5);
    ctx.lineTo(x - r - 5, y);
    ctx.closePath();
    ctx.stroke();
    ctx.setLineDash([]);
  }
  if (scene.small) {
    ctx.font = `10px ${theme.font}`;
    ctx.fillStyle = theme.muted;
    ctx.textAlign = "left";
    ctx.textBaseline = "bottom";
    for (const [name, p] of doc.truth) {
      const [x, y] = g.at(p);
      ctx.fillText(name, x + r + 3, y - r - 1);
    }
  }
}

/** The points the code holds after step `k`, with what they came from. */
function drawMarks(scene: Scene, k: number) {
  const { ctx, theme, replay } = scene;
  const g = geo(scene);
  const r = radius(scene);
  const count = k < 0 ? 0 : replay.marksUpTo[Math.min(k, replay.marksUpTo.length - 1)]!;
  const filled = new Set<string>();
  for (let m = 0; m < count; m++) if (!replay.marks[m]!.ring) filled.add(replay.marks[m]!.name);
  // Edges first.
  ctx.lineWidth = 1;
  for (let m = 0; m < count; m++) {
    const mark = replay.marks[m]!;
    if (mark.from.length === 0) continue;
    const latest = mark.step === k;
    const color = latest ? theme.accent : theme.inkSoft;
    const to = g.at(mark.point);
    if (mark.def.kind === "offset") drawArrow(scene, g.at(mark.from[0]!), to, color, latest ? 2 : 1);
    else {
      ctx.strokeStyle = color;
      ctx.lineWidth = latest ? 2 : 1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      const a = g.at(mark.from[0]!);
      const b = g.at(mark.from[1]!);
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(b[0], b[1]);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }
  // Then the points: rings for Arnau's "at" points not used yet, solid for the rest.
  const solid = new Path2D();
  const rings = new Path2D();
  const offMap: Mark[] = [];
  const seen = new Set<string>();
  for (let m = count - 1; m >= 0; m--) {
    const mark = replay.marks[m]!;
    const key = `${mark.name}@${mark.point[0]},${mark.point[1]}`;
    if (seen.has(key)) continue;
    seen.add(key);
    if (mark.ring && filled.has(mark.name)) continue;
    const [x, y] = g.at(mark.point);
    if (!g.inside(mark.point)) offMap.push(mark);
    const path = mark.ring ? rings : solid;
    path.moveTo(x + r, y);
    path.arc(x, y, r, 0, Math.PI * 2);
  }
  ctx.strokeStyle = theme.accent;
  ctx.lineWidth = 1.2;
  ctx.stroke(rings);
  ctx.fillStyle = theme.accent;
  ctx.globalAlpha = 0.85;
  ctx.fill(solid);
  ctx.globalAlpha = 1;
  // Points off the map are pinned to its edge, their labels stacked away from it.
  offMap.reverse().forEach((mark, i) => {
    const [x, y] = g.at(mark.point);
    const dir = y > scene.map.y + scene.map.h / 2 ? -1 : 1;
    drawLabel(scene, `${mark.name} = ${xy(mark.point)} (off the map)`, x, y + dir * (8 + 16 * (i + 1)), "center", theme.accent, 10, scene.map);
  });
  // Names worked out more than once (Aleix's has no memo).
  if (scene.small) {
    const times = new Map<string, number>();
    for (let m = 0; m < count; m++) times.set(replay.marks[m]!.name, replay.marks[m]!.nth);
    for (const [name, n] of times) {
      if (n < 2) continue;
      const p = replay.marks.find((m) => m.name === name)!.point;
      const [x, y] = g.at(p);
      drawLabel(scene, `×${n}`, x + r + 3, y + r + 8, "left", theme.accent, 9);
    }
  }
}

function ringAt(scene: Scene, p: Point, color: string, size = 2.4, width = 2) {
  const { ctx } = scene;
  const g = geo(scene);
  const [x, y] = g.at(p);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.arc(x, y, radius(scene) * size + 2, 0, Math.PI * 2);
  ctx.stroke();
}

/** A label next to a location on the map, if the drawing knows where it is. */
function tagAt(scene: Scene, name: string, text: string, color: string, point?: Point) {
  const p = point ?? scene.doc.truth.get(name);
  if (!p) return false;
  const g = geo(scene);
  const [x, y] = g.at(p);
  const below = y < scene.map.y + 40;
  drawLabel(scene, text, x, y + (below ? 1 : -1) * (radius(scene) * 2.4 + 14), "center", color, 10, scene.map);
  return true;
}

/** The call stack as a dashed path through the names being resolved (those that have a place). */
function drawStackPath(scene: Scene, names: string[]) {
  const { ctx, theme, doc } = scene;
  const g = geo(scene);
  const pts = names.map((n) => doc.truth.get(n)).filter((p): p is Point => Boolean(p));
  if (pts.length > 1) {
    ctx.strokeStyle = theme.text;
    ctx.globalAlpha = 0.5;
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    pts.forEach((p, i) => {
      const [x, y] = g.at(p);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
  }
  for (let i = 0; i < pts.length - 1; i++) ringAt(scene, pts[i]!, theme.muted, 1.6, 1);
}

function drawHud(scene: Scene, bits: string[]) {
  const { ctx, theme } = scene;
  ctx.font = `11px ${theme.font}`;
  ctx.fillStyle = theme.muted;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(bits.join(" · "), PAD, HUD_Y);
}

function drawAnswer(scene: Scene, t: number) {
  const { ctx, theme, map, schedule, model } = scene;
  const at = schedule.answerAt;
  if (t < at) return;
  const p = ease(clamp((t - at) / 0.5, 0, 1));
  const text = model.error ? model.error : printed(model);
  ctx.font = `700 16px ${theme.font}`;
  const w = Math.min(map.w - 24, ctx.measureText(text).width + 36);
  const h = 42;
  const x = map.x + (map.w - w) / 2;
  const y = map.y + map.h - h - 26;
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
  let shown = text;
  while (shown.length > 4 && ctx.measureText(shown).width > w - 20) shown = shown.slice(0, -2);
  ctx.fillText(shown === text ? text : `${shown}…`, x + w / 2, y + h / 2 + 1);
  ctx.restore();
  if (model.answer) {
    const g = geo(scene);
    ringAt(scene, model.answer, theme.accent, 3 + 1.5 * (1 - p), 2);
    const [px, py] = g.at(model.answer);
    // The ghost names it already on a sample.
    if (!scene.small) drawLabel(scene, GOAL, px, py - radius(scene) * 3 - 16, "center", theme.accent, 11);
  }
}

// --- the reading, as each file does it -----------------------------------------------------

/** What reading line `def` did, in the file's terms. */
function readEffect(scene: Scene, s: AnyStep): string {
  const def = s.def!;
  if (scene.model.kind === "aleix") return (s as AleixStep).appended ? "[...current, action]" : "[action]";
  if (scene.model.kind === "arnau") {
    const a = s as ArnauStep;
    const fill = a.filled!.length ? `fillIfEmpty ${a.filled!.join(", ")} · ` : "";
    const effect = { new: "new Instruction", found: "found = true", ignored: "found: ignored", push: "posF.push" }[a.effect!];
    return fill + effect;
  }
  const r = s as ReferenceStep;
  if (def.kind === "at") return r.learned ? "learn" : "known: ignored";
  return `wait on ${def.refs.join(", ")}`;
}

function drawReading(scene: Scene, k: number) {
  const { theme, doc, model } = scene;
  const steps: AnyStep[] = model.steps;
  const title = model.kind === "aleix" ? "locations: reading the lines" : model.kind === "arnau" ? "positions: reading the lines" : "reading: learn the \"at\" lines, the rest wait";
  const rows = drawSidePanel(scene, title);
  const line = k;
  const room = Math.max(3, Math.floor((rows.left - 70) / 18));
  const from = clamp(line - Math.floor(room / 2), 0, Math.max(0, doc.defs.length - room));
  for (let i = from; i < Math.min(doc.defs.length, from + room); i++) {
    const done = i <= line;
    rows.line(doc.lines[doc.defs[i]!.line]!, done ? theme.text : theme.muted, 11, false, i === line, done ? readEffect(scene, steps[i]!) : undefined);
  }
  rows.gap(8);
  const read = Math.min(doc.defs.length, line + 1);
  rows.line(`line ${fmt(read)} / ${fmt(doc.defs.length)}`, theme.muted, 10);
  if (model.kind === "aleix") {
    rows.line(`locations.size = ${fmt(new Set(doc.defs.slice(0, read).map((d) => d.name)).size)}`, theme.accent, 11, true);
  } else if (model.kind === "arnau") {
    const names = new Set<string>();
    for (const d of doc.defs.slice(0, read)) {
      names.add(d.name);
      for (const r of d.refs) names.add(r);
    }
    const found = new Set(doc.defs.slice(0, read).filter((d) => d.kind === "at").map((d) => d.name)).size;
    rows.line(`positions.size = ${fmt(names.size)}`, theme.accent, 11, true);
    rows.line(`found (the "at" names) = ${fmt(found)}`, theme.text, 10);
  } else {
    const r = steps[clamp(k, 0, steps.length - 1)] as ReferenceStep;
    const waits = new Set<string>();
    for (const d of doc.defs.slice(0, read)) for (const x of d.refs) waits.add(x);
    rows.line(`known.size = ${fmt(k < 0 ? 0 : r.known)}`, theme.accent, 11, true);
    rows.line(`waitingOn.size = ${fmt(waits.size)}`, theme.text, 10);
  }
}

// --- Aleix ------------------------------------------------------------------------------

/** The action as the panel names it: "k/n · recipe". */
function actionText(scene: Scene, name: string, k: number): string {
  const actions = scene.doc.byName.get(name) ?? [];
  if (k < 0) return `${actions.length} action${actions.length === 1 ? "" : "s"}`;
  return `${k + 1}/${actions.length} · ${recipe(scene.doc, actions[k]!)}`;
}

function aleixCaption(scene: Scene, s: AleixStep): string {
  switch (s.op) {
    case "call":
      return `resolveRecipe(${s.name}): ${actionText(scene, s.name, -1)}`;
    case "try":
      return `${s.name}: action ${actionText(scene, s.name, s.k)}`;
    case "missing":
      return `${s.missing} is not in locations: null`;
    case "null":
      return `${s.name}: a point came back null: null`;
    case "value":
      return `${s.name} = ${xy(s.point)}`;
    case "return":
      return s.point ? `return ${s.name} = ${xy(s.point)}` : `${s.name}: every action returned null`;
    default:
      return "";
  }
}

function drawAleix(scene: Scene, t: number, m: AleixModel) {
  const { theme, schedule, replay, doc } = scene;
  const { beat } = beatAt(schedule, t);
  const k = beat.step >= 0 ? beat.step : t >= schedule.answerAt ? m.steps.length - 1 : -1;
  const s = k >= 0 ? m.steps[k]! : undefined;
  drawMarks(scene, k);
  const reading = !s || s.op === "read";
  if (s && !reading && t < schedule.answerAt) {
    const names = s.stack.map((f) => f.name);
    drawStackPath(scene, names);
    const top = s.stack.at(-1);
    if (top) {
      const color = s.op === "missing" || s.op === "null" || (s.op === "return" && !s.point) ? theme.muted : theme.text;
      const p = doc.truth.get(top.name);
      if (p) ringAt(scene, s.point ?? p, color);
      if (!tagAt(scene, top.name, aleixCaption(scene, s), color, s.point ?? undefined)) {
        drawLabel(scene, `${aleixCaption(scene, s)} (no place on the map)`, scene.map.x + scene.map.w / 2, scene.map.y + 14, "center", color);
      }
    }
  }
  // The panel.
  if (reading && t < schedule.answerAt) {
    drawReading(scene, k);
  } else {
    const rows = drawSidePanel(scene, t >= schedule.answerAt ? "console.log(idToFind, resolveRecipe(...))" : "resolveRecipe calls, SHOVEL first");
    const stack = t >= schedule.answerAt ? [] : (s?.stack ?? []);
    const room = Math.max(2, Math.floor((rows.left - 110) / 18));
    const skip = Math.max(0, stack.length - room);
    if (skip > 0) rows.line(`… ${skip} more calls below`, theme.muted, 10);
    stack.slice(skip).forEach((f, i) => {
      const last = i + skip === stack.length - 1;
      const waiting = f.sub === 1 ? (doc.byName.get(f.name)![f.k]!.kind === "between" ? "point1" : "pointTo") : f.sub === 2 ? "point2" : "";
      const right = waiting ? `→ ${waiting}` : last ? s!.op : "";
      rows.line(`${f.name} ${f.k < 0 ? actionText(scene, f.name, -1) : actionText(scene, f.name, f.k).replace(" · ", " ")}`, last ? theme.accent : theme.text, 10, last, last, right);
    });
    if (t >= schedule.answerAt) rows.line(m.error ?? printed(m), theme.accent, 13, true);
    rows.gap(8);
    const c = replay.counters;
    const at = Math.max(0, k);
    rows.line(`resolveRecipe calls  ${fmt(c.calls![at]!)}`, theme.muted, 10);
    rows.line(`actions run          ${fmt(c.actions![at]!)}`, theme.muted, 10);
    rows.line(`actions → null       ${fmt(c.nulls![at]!)}`, theme.muted, 10);
    rows.line(`depth                ${stack.length}`, theme.muted, 10);
  }
  const c = replay.counters;
  const at = Math.max(0, k);
  drawHud(scene, [...hudInput(scene), `${fmt(c.calls![at]!)} CALLS`]);
  scene.status(
    t >= schedule.answerAt
      ? (m.error ?? printed(m))
      : reading
        ? `Reading line ${fmt(Math.min(doc.defs.length, k + 1))} / ${fmt(doc.defs.length)} into locations`
        : `resolveRecipe(${s!.stack.at(-1)?.name ?? GOAL}) · depth ${s!.stack.length} · ${fmt(c.calls![at]!)} calls`,
  );
}

function traceAleix(scene: Scene, t: number, m: AleixModel): Trace {
  const code = CODE[""];
  const { beat, frac } = beatAt(scene.schedule, t);
  if (t >= scene.schedule.answerAt || beat.step < 0) {
    if (t < scene.schedule.resolveAt) return { line: code.readNew, vars: {} };
    return { line: code.top, vars: { idToFind: GOAL, "resolveRecipe(...)": m.answer ? `[${m.answer.join(", ")}]` : "null" } };
  }
  const s = m.steps[beat.step]!;
  const def = s.def;
  if (s.op === "read") return { line: s.appended ? code.readAppend : code.readNew, vars: { key: s.name, unparsedAction: recipe(scene.doc, def!) } };
  const parent = s.stack.at(-2);
  switch (s.op) {
    case "call": {
      if (frac < 0.5 || !beat.detail) {
        if (!parent) return { line: code.top, vars: { idToFind: GOAL } };
        const pdef = scene.doc.byName.get(parent.name)![parent.k]!;
        const line = pdef.kind === "offset" ? code.pointTo : parent.sub === 1 ? code.point1 : code.point2;
        return { line, vars: { [pdef.kind === "offset" ? "to" : parent.sub === 1 ? "pointId1" : "pointId2"]: s.name } };
      }
      return { line: code.loop, vars: { actions: `[${scene.doc.byName.get(s.name)!.length} × Action] (${s.name})` } };
    }
    case "try": {
      if (frac < 0.45 || !beat.detail) return { line: code.run, vars: { action: recipe(scene.doc, def!) } };
      if (def!.kind === "at") return { line: code.atSplit, vars: { action: recipe(scene.doc, def!) } };
      if (def!.kind === "between") return { line: code.lookup1, vars: { pointId1: def!.refs[0]!, pointId2: def!.refs[1]! } };
      return { line: code.lookupTo, vars: { vectorUnparsed: recipe(scene.doc, def!).split(" from ")[0]!, to: def!.refs[0]! } };
    }
    case "missing":
      if (def!.kind === "between") {
        const has = (n: string) => (scene.doc.byName.has(n) ? `[${scene.doc.byName.get(n)!.length} × Action]` : "undefined");
        return { line: code.missing2, vars: { pointRecipe1: has(def!.refs[0]!), pointRecipe2: has(def!.refs[1]!) } };
      }
      return { line: code.missingTo, vars: { to: def!.refs[0]!, pointToRecipe: "undefined" } };
    case "null": {
      const f = s.stack.at(-1)!;
      if (def!.kind === "between") return { line: code.null2, vars: { point1: xy(f.point1), point2: "null" } };
      return { line: code.nullTo, vars: { pointTo: "null" } };
    }
    case "value": {
      const placed = s.placed!;
      if (def!.kind === "at") return { line: code.atValue, vars: { action: recipe(scene.doc, def!) } };
      if (def!.kind === "between") return { line: code.half, vars: { point1: `[${xy(placed.from[0])}]`, point2: `[${xy(placed.from[1])}]` } };
      return { line: code.sum, vars: { pointTo: `[${xy(placed.from[0])}]`, distance: `[${def!.by!.join(",")}]` } };
    }
    case "return":
      if (s.point) return { line: code.found, vars: { res: `[${xy(s.point)}]` } };
      return { line: code.none, vars: { actions: `[${scene.doc.byName.get(s.name)!.length} × Action] (${s.name})` } };
  }
}

// --- Arnau ------------------------------------------------------------------------------

function fnText(fn: PosFn | undefined): string {
  if (!fn) return "";
  if (fn.kind === "at") return `posAt(${xy(fn.point)})`;
  if (fn.kind === "from") return `posFrom(${fn.base}, ${fn.by.join(",")})`;
  return `posBetween(${fn.a}, ${fn.b})`;
}

function arnauCaption(s: ArnauStep): string {
  switch (s.op) {
    case "get":
      return `${s.name}.getPosition()`;
    case "cached":
      return `${s.name} found: ${xy(s.point)}`;
    case "mecorro":
      return `${s.name}: posF is empty: MECORRO! (0,0)`;
    case "shift":
      return `${s.name}: auxF = ${fnText(s.fn)}`;
    case "value":
      return `${s.name} = ${xy(s.point)}`;
    case "store":
      return `${s.name} found = true`;
    default:
      return "";
  }
}

function drawArnau(scene: Scene, t: number, m: ArnauModel) {
  const { theme, schedule, replay, doc } = scene;
  const { beat } = beatAt(schedule, t);
  const k = beat.step >= 0 ? beat.step : t >= schedule.answerAt ? m.steps.length - 1 : -1;
  const s = k >= 0 ? m.steps[k]! : undefined;
  drawMarks(scene, k);
  const reading = !s || s.op === "read";
  if (s && !reading && t < schedule.answerAt) {
    drawStackPath(scene, s.stack.map((f) => f.name));
    const top = s.stack.at(-1);
    if (top) {
      const color = s.op === "mecorro" ? theme.muted : theme.text;
      const p = s.point ?? doc.truth.get(top.name);
      if (p) ringAt(scene, p, color);
      if (!tagAt(scene, top.name, arnauCaption(s), color, s.point)) {
        drawLabel(scene, `${arnauCaption(s)} (no place on the map)`, scene.map.x + scene.map.w / 2, scene.map.y + 14, "center", color);
      }
    }
  }
  const c = replay.counters;
  const at = Math.max(0, k);
  const mecorros = c.mecorro![at]!;
  if (reading && t < schedule.answerAt) drawReading(scene, k);
  else {
    const done = t >= schedule.answerAt;
    const rows = drawSidePanel(scene, done ? "console.log(...getPosition().toString())" : "getPosition calls, SHOVEL first");
    const stack = done ? [] : (s?.stack ?? []);
    const room = Math.max(2, Math.floor((rows.left - 130) / 18));
    const skip = Math.max(0, stack.length - room);
    if (skip > 0) rows.line(`… ${skip} more calls below`, theme.muted, 10);
    stack.slice(skip).forEach((f, i) => {
      const last = i + skip === stack.length - 1;
      const right = f.sub === 1 ? (f.fn?.kind === "between" ? "→ posA" : "→ pos") : f.sub === 2 ? "→ posB" : last ? s!.op : "";
      rows.line(`${f.name} ${f.fn ? fnText(f.fn) : ""}`, last ? theme.accent : theme.text, 10, last, last, right);
    });
    if (done) {
      for (let i = 0; i < m.mecorros; i++) rows.line("MECORRO!", theme.text, 12);
      rows.line(m.error ?? printed(m), theme.accent, 13, true);
    }
    rows.gap(8);
    rows.line(`getPosition calls     ${fmt(c.calls![at]!)}`, theme.muted, 10);
    rows.line(`found, posF[0]()      ${fmt(c.cached![at]!)}`, theme.muted, 10);
    rows.line(`found = true (stored) ${fmt(c.found![at]!)}`, theme.muted, 10);
    rows.line(`MECORRO!              ${fmt(mecorros)}`, mecorros > 0 ? theme.accent : theme.muted, 10, mecorros > 0);
    rows.line(`depth                 ${stack.length}`, theme.muted, 10);
  }
  drawHud(scene, [...hudInput(scene), `${fmt(c.calls![at]!)} CALLS`]);
  scene.status(
    t >= schedule.answerAt
      ? [...Array.from({ length: m.mecorros }, () => "MECORRO!"), m.error ?? printed(m)].join(" · ")
      : reading
        ? `Reading line ${fmt(Math.min(doc.defs.length, k + 1))} / ${fmt(doc.defs.length)} into positions`
        : `${s!.stack.at(-1)?.name ?? GOAL}.getPosition() · depth ${s!.stack.length} · ${fmt(c.calls![at]!)} calls · ${mecorros ? `MECORRO! ×${mecorros}` : `${fmt(c.found![at]!)} stored`}`,
  );
}

/** What `getPosition` sees in its Instruction when called: the next step tells. */
function getVars(m: ArnauModel, step: number): Record<string, string | number> {
  const next = m.steps[step + 1];
  if (next?.op === "cached") return { "this.found": "true" };
  return { "this.found": "false", "this.posF.length": next?.op === "shift" ? next.length! : 0 };
}

function traceArnau(scene: Scene, t: number, m: ArnauModel): Trace {
  const code = CODE.arnau;
  const { beat, frac } = beatAt(scene.schedule, t);
  if (t >= scene.schedule.answerAt || beat.step < 0) {
    if (t < scene.schedule.resolveAt) return { line: code.readAt, vars: {} };
    return { line: code.top, vars: { "toString()": m.answer ? printed(m) : "" } };
  }
  const s = m.steps[beat.step]!;
  const fn = s.fn;
  if (s.op === "read") {
    const def = s.def!;
    const aux = `[${scene.doc.lines[def.line]!.split(" ").map((w) => `"${w}"`).join(",")}]`;
    const effectLine = code[s.effect!];
    const phases: string[] = def.kind === "at" ? [code.readAt] : def.kind === "offset" ? [code.fillFrom] : [code.fillC, code.fillD];
    if (s.filled!.length && def.kind !== "at") phases.push(code.filled);
    phases.push(def.kind === "at" ? code.readAt : def.kind === "offset" ? code.readFrom : code.readBetween, effectLine);
    const line = beat.detail ? phases[Math.min(phases.length - 1, Math.floor(frac * phases.length))]! : phases.at(-2)!;
    return { line, vars: { aux, name: s.name, found: String(s.effect === "found" || s.effect === "ignored" || (s.effect === "new" && def.kind === "at")) } };
  }
  const parent = s.stack.at(-2);
  switch (s.op) {
    case "get":
      if (frac < 0.5 || !beat.detail) {
        if (!parent) return { line: code.top, vars: {} };
        return { line: parent.fn?.kind === "between" ? code.between : code.from, vars: { [parent.fn?.kind === "between" ? (parent.sub === 1 ? "posA" : "posB") : "pos"]: `${s.name}.getPosition` } };
      }
      return { line: code.get, vars: getVars(m, beat.step) };
    case "cached":
      return { line: code.cached, vars: { "this.found": "true", "this.posF[0]": fnText(fn), "this.posF[0]()": xy(s.point) } };
    case "mecorro":
      return { line: code.mecorro, vars: { "this.found": "false", "this.posF.length": 0 } };
    case "shift":
      return { line: frac < 0.5 || !beat.detail ? code.shift : code.pushBack, vars: { auxF: fnText(fn), "this.posF.length": s.length! } };
    case "value":
      return { line: code.run, vars: { auxF: fnText(fn), aux: xy(s.point) } };
    case "store": {
      const line = !beat.detail ? code.store : frac < 0.4 ? code.store : frac < 0.7 ? code.setFound : code.ret;
      return { line, vars: { aux: xy(s.point), "this.found": "true" } };
    }
  }
}

// --- the reference ---------------------------------------------------------------------

function drawReference(scene: Scene, t: number, m: ReferenceModel) {
  const { theme, schedule, replay, doc } = scene;
  const { beat } = beatAt(schedule, t);
  const k = beat.step >= 0 ? beat.step : t >= schedule.answerAt ? m.steps.length - 1 : -1;
  const s = k >= 0 ? m.steps[k]! : undefined;
  drawMarks(scene, k);
  const reading = !s || s.op === "read";
  const done = t >= schedule.answerAt;
  if (s && !reading && !done) {
    const woken = m.newlyKnown[s.i]!;
    const wp = doc.truth.get(woken);
    if (wp) ringAt(scene, wp, theme.text);
    if (s.op === "wake") tagAt(scene, woken, `newlyKnown[${s.i}] = ${woken}: ${s.rules} waiting`, theme.text);
    else {
      const tp = s.point ?? doc.truth.get(s.name);
      if (wp && tp) {
        const g = geo(scene);
        const { ctx } = scene;
        const a = g.at(wp);
        const b = g.at(tp);
        ctx.strokeStyle = s.learned ? theme.accent : theme.muted;
        ctx.lineWidth = 1;
        ctx.setLineDash([2, 3]);
        ctx.beginPath();
        ctx.moveTo(a[0], a[1]);
        ctx.lineTo(b[0], b[1]);
        ctx.stroke();
        ctx.setLineDash([]);
        ringAt(scene, tp, s.learned ? theme.accent : theme.muted, 1.8, 1.5);
      }
      const text = s.learned ? `learn ${s.name} = ${xy(s.point)}` : s.point ? `${s.name}: known already` : `${s.name}: ${s.unknown!.join(", ")} not known`;
      if (!tagAt(scene, s.name, text, s.learned ? theme.accent : theme.muted, s.point)) tagAt(scene, woken, text, theme.muted);
    }
  }
  if (reading && !done) drawReading(scene, k);
  else {
    const rows = drawSidePanel(scene, done ? "known.get(goalName)" : "newlyKnown, in order: wake the rules waiting on each");
    if (s && !done) {
      const woken = m.newlyKnown[s.i]!;
      rows.line(`i = ${s.i}   newlyKnown[i] = ${woken}`, theme.accent, 11, true);
      rows.line(`newlyKnown.length = ${fmt(s.known)}`, theme.muted, 10);
      rows.gap(4);
      rows.line(`waitingOn.get(${woken}):`, theme.text, 10);
      // The rules of this wake, up to the one under way.
      let w = k;
      while (w > 0 && m.steps[w]!.op !== "wake") w--;
      const wake = m.steps[w]!;
      const room = Math.max(2, Math.floor((rows.left - 100) / 18));
      const rules = m.steps.slice(w + 1, w + 1 + (wake.rules ?? 0));
      const upto = k - w;
      const from = clamp(upto - room + 1, 0, Math.max(0, rules.length - room));
      if (rules.length === 0) rows.line("  (none)", theme.muted, 10);
      rules.slice(from, from + room).forEach((r, j) => {
        const idx = from + j + 1;
        const doneRule = idx <= upto;
        const right = !doneRule ? "" : r.learned ? `learn ${xy(r.point)}` : r.point ? "known already" : `${r.unknown!.join(", ")} unknown`;
        rows.line(`  ${r.name} is ${recipe(doc, r.def!)}`, doneRule ? (r.learned ? theme.accent : theme.text) : theme.muted, 11, false, idx === upto, right);
      });
      if (from + room < rules.length) rows.line(`  … ${rules.length - from - room} more`, theme.muted, 10);
    }
    if (done) rows.line(m.error ?? printed(m), theme.accent, 13, true);
    rows.gap(8);
    const c = replay.counters;
    const at = Math.max(0, k);
    rows.line(`known.size        ${fmt(s?.known ?? 0)}`, theme.muted, 10);
    rows.line(`rules applied     ${fmt(c.applied![at]!)}`, theme.muted, 10);
    rows.line(`learned by rules  ${fmt(c.learned![at]!)}`, theme.muted, 10);
  }
  drawHud(scene, [...hudInput(scene), `${fmt(s?.known ?? 0)} KNOWN`]);
  scene.status(
    done
      ? (m.error ?? printed(m))
      : reading
        ? `Reading line ${fmt(Math.min(doc.defs.length, k + 1))} / ${fmt(doc.defs.length)} · known.size ${fmt(s?.known ?? 0)}`
        : `newlyKnown[${s!.i}] = ${m.newlyKnown[s!.i]} · known.size ${fmt(s!.known)} · ${fmt(replay.counters.applied![k]!)} rules applied`,
  );
}

function traceReference(scene: Scene, t: number, m: ReferenceModel): Trace {
  const code = CODE.reference;
  const { beat, frac } = beatAt(scene.schedule, t);
  if (t >= scene.schedule.answerAt || beat.step < 0) {
    if (t < scene.schedule.resolveAt) return { line: code.learnAt, vars: {} };
    const p = m.answer;
    return { line: frac < 0.3 && beat.step >= 0 ? code.end : code.print, vars: p ? { x: p[0], y: p[1] } : { point: "undefined" } };
  }
  const s = m.steps[beat.step]!;
  const def = s.def;
  if (s.op === "read") {
    if (def!.kind === "at") {
      const line = !beat.detail || frac < 0.5 ? code.learnAt : s.learned ? code.learned : code.seen;
      return { line, vars: { target: s.name, point: xy(s.point) } };
    }
    if (def!.kind === "offset") return { line: code.waitFrom, vars: { target: s.name, "rule.from": def!.refs[0]! } };
    return { line: !beat.detail || frac < 0.5 ? code.waitFirst : code.waitSecond, vars: { target: s.name, "rule.first": def!.refs[0]!, "rule.second": def!.refs[1]! } };
  }
  if (s.op === "wake") {
    return { line: frac < 0.5 || !beat.detail ? code.walk : code.rules, vars: { i: s.i, "newlyKnown[i]": m.newlyKnown[s.i]!, "newlyKnown.length": s.known } };
  }
  const rule = `${s.name} is ${recipe(scene.doc, def!)}`;
  const point = s.point ? `{ x: ${s.point[0]}, y: ${s.point[1]} }` : "undefined";
  if (!beat.detail) return { line: code.apply, vars: { rule, point } };
  if (frac < 0.35) return { line: code.apply, vars: { rule } };
  if (frac < 0.7) return { line: def!.kind === "offset" ? code.offset : code.between, vars: { rule, point } };
  return { line: code.learn, vars: { rule, point } };
}

// --- sound and chapters --------------------------------------------------------------------

function soundCues(scene: Scene): SoundCue[] {
  const { schedule, model, replay } = scene;
  const cues: SoundCue[] = [];
  const steps: AnyStep[] = model.steps;
  let sweeps = 0;
  const pitchOf = (name: string) => scaleStep(Math.max(0, 8 - Math.min(8, replay.depth.get(name) ?? 8)));
  for (const beat of schedule.beats) {
    if (beat.step < 0) continue;
    const s = steps[beat.step]!;
    const at = beat.start + beat.dur * 0.5;
    if (!beat.detail && sweeps++ > 500 && sweeps % 4) continue;
    switch (s.op) {
      case "read":
        if (beat.detail) cues.push({ at: beat.start, sound: "tick", gain: 0.22, pitch: scaleStep(beat.step % 5) });
        else if (beat.step === 0) cues.push({ at: beat.start, sound: "whoosh", gain: 0.3 });
        else if (s.placed && model.kind === "reference" && beat.step % 3 === 0) cues.push({ at: beat.start, sound: "pop", gain: 0.12, pitch: scaleStep(beat.step % 5) });
        break;
      case "call":
      case "get":
      case "wake":
        cues.push({ at: beat.start, sound: "tick", gain: beat.detail ? 0.3 : 0.12, pitch: scaleStep(-1 + ((s as AleixStep).stack?.length ?? 0) % 5) });
        break;
      case "missing":
      case "null":
      case "mecorro":
        cues.push({ at, sound: "lock", gain: 0.4 });
        break;
      case "value":
        cues.push({ at, sound: "coin", gain: beat.detail ? 0.5 : 0.22, pitch: pitchOf(s.name) });
        break;
      case "apply":
        if (s.placed) cues.push({ at, sound: beat.detail ? "coin" : "pop", gain: beat.detail ? 0.5 : 0.2, pitch: pitchOf(s.name) });
        break;
      case "cached":
        if (beat.detail) cues.push({ at, sound: "ding", gain: 0.3, pitch: scaleStep(2) });
        break;
      default:
        break;
    }
  }
  cues.push({ at: schedule.answerAt, sound: "boom" });
  cues.push({ at: schedule.answerAt, sound: "jackpot", gain: 0.9 });
  return cues.sort((a, b) => a.at - b.at);
}

/** SHOVEL's own branches: the first call into each name of its first action that gets that far. */
function branchesOf(doc: Doc, model: Day7Model): { step: number; label: string }[] {
  if (model.kind === "reference") return [];
  const out: { step: number; label: string }[] = [];
  const seen = new Set<string>();
  model.steps.forEach((s, i) => {
    if (s.stack.length !== 2 || (s.op !== "call" && s.op !== "get") || seen.has(s.name)) return;
    const parent = s.stack[0]!;
    if (model.kind === "aleix") {
      const p = parent as { k: number; sub: number };
      const def = doc.byName.get(GOAL)![p.k]!;
      const label = def.kind === "offset" ? `pointTo ${s.name}` : p.sub === 1 ? `point1 ${s.name}` : `point2 ${s.name}`;
      out.push({ step: i, label });
    } else {
      const p = parent as { fn?: PosFn; sub: number };
      const label = p.fn?.kind === "between" ? (p.sub === 1 ? `posA ${s.name}` : `posB ${s.name}`) : `pos ${s.name}`;
      out.push({ step: i, label });
    }
    seen.add(s.name);
  });
  return out.slice(0, 4);
}

// --- entry point ---------------------------------------------------------------------------------

function hudInput(scene: Scene): string[] {
  const { doc } = scene;
  const count = (k: string) => doc.defs.filter((d) => d.kind === k).length;
  return [`${fmt(doc.defs.length)} LINES`, `${fmt(doc.byName.size)} NAMES`, `${count("at")} AT`, `${count("between")} BETWEEN`, `${count("offset")} OFFSETS`];
}

function inputLabel(text: string): string {
  const lines = text.split("\n");
  const names = new Set(lines.map((l) => l.split(" is ")[0]));
  return `${fmt(lines.length)} lines, ${fmt(names.size)} names`;
}

export default defineVisualization({
  parts: [1],
  options: [
    {
      id: "version",
      label: "Input",
      choices: [
        { value: "small", label: `Sample · ${inputLabel(sample)}` },
        { value: "edge", label: `Dead recipes first · ${inputLabel(sampleEdge)}` },
        { value: "full", label: (input) => `${input.name} · ${inputLabel(input.text)}`, needsInput: true },
      ],
    },
  ],

  run({ canvas, ctx, width, height, input, variant, options, play, status, onResize, onThemeChange }) {
    const text = options.version === "full" ? input : options.version === "edge" ? sampleEdge : sample;
    const v = variant ?? "";
    const { doc, model } = solve(text, v);
    if (doc.defs.length === 0) {
      status("No locations in the input");
      return;
    }
    const pts = [...doc.truth.values()];
    if (pts.length === 0) pts.push([0, 0], [1, 1]);
    const xs = pts.map((p) => p[0]);
    const ys = pts.map((p) => p[1]);
    const padX = Math.max(1, (Math.max(...xs) - Math.min(...xs)) * 0.06);
    const padY = Math.max(1, (Math.max(...ys) - Math.min(...ys)) * 0.06);
    const bounds = { x0: Math.min(...xs) - padX, y0: Math.min(...ys) - padY, x1: Math.max(...xs) + padX, y1: Math.max(...ys) + padY };
    const small = doc.defs.length <= 40;
    const schedule = createSchedule(model, small, branchesOf(doc, model));
    const scene: Scene = {
      ctx,
      theme: readTheme(canvas),
      width,
      height,
      variant: v,
      small,
      doc,
      model,
      schedule,
      replay: createReplay(doc, model),
      bounds,
      status,
      ...frameOf(width, height),
    };
    onResize((s) => Object.assign(scene, { width: s.width, height: s.height }, frameOf(s.width, s.height)));
    onThemeChange(() => (scene.theme = readTheme(canvas)));
    const draw = (t: number) => {
      ctx.clearRect(0, 0, scene.width, scene.height);
      drawMapFrame(scene);
      drawGhosts(scene);
      if (model.kind === "aleix") drawAleix(scene, t, model);
      else if (model.kind === "arnau") drawArnau(scene, t, model);
      else drawReference(scene, t, model);
      drawAnswer(scene, t);
    };
    const trace = (t: number): Trace => (model.kind === "aleix" ? traceAleix(scene, t, model) : model.kind === "arnau" ? traceArnau(scene, t, model) : traceReference(scene, t, model));
    play({ duration: schedule.duration, draw, autoSpeed: autoSpeedOf(schedule), chapters: schedule.chapters, trace, cues: soundCues(scene) });
  },
});
