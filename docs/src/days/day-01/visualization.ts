/**
 * Day 1 as moving boxes: every number of the input is a box that flies from
 * the input tape into the bucket of its value, buckets get sorted by how many
 * boxes they hold, and the first three values are multiplied.
 *
 * Everything is drawn from the timeline position alone, so it can be scrubbed.
 * Drawn like a blueprint: outlines in the accent ink, the box that just
 * landed filled solid.
 *
 * Sounds like a slot machine: every box pops off the tape and lands with a
 * coin whose pitch climbs with the height of its stack, sorting spins like a
 * reel, and the answer is a bass drop plus a jackpot.
 */
import type { Part } from "../../domain/day";
import { scaleStep, type SoundCue } from "../../domain/sound";
import { defineVisualization, type Chapter, type Timeline, type Trace } from "../../domain/visualization";
import { parseNumbers, solve, type Day1Model } from "./model";
import sample from "./sample.txt?raw";

type Version = "small" | "full";

interface Pace {
  /** Seconds (at 1×) between two boxes leaving the tape. */
  spawn: number;
  /** Seconds (at 1×) a box takes to reach its bucket. */
  fly: number;
  /** Auto speed after `k` boxes have left the tape. */
  autoSpeed(k: number): number;
}

const PACES: Record<Version, Pace> = {
  small: { spawn: 0.7, fly: 1.1, autoSpeed: (k) => 1 + k / 12 },
  // Slow for the first ~20 boxes, then keeps accelerating (capped by the player).
  full: { spawn: 0.4, fly: 0.9, autoSpeed: (k) => 1 + (k / 20) ** 2 },
};

/**
 * Real seconds the counting takes to slow down by a factor of e before the
 * sort: set so that the player's top speed (256×) comes down to 1× in 1 s.
 * See `brake`.
 */
const BRAKE = 1 / Math.log(256);

/**
 * Highest auto speed with `left` timeline seconds of counting to go: it falls
 * linearly to 1× at the end, which plays as an exponential slow-down instead
 * of a sudden drop.
 */
const brake = (left: number) => 1 + Math.max(0, left) / BRAKE;

const PAD = 16;
const TAPE_Y = 24;
const GRID_TOP = 76;
/** Timeline seconds a landed box stays highlighted while it cools down to "counted". */
const LAND_GLOW = 0.5;
const ARC = 40;
const SORT = 2.4;
const TAG_STAGGER = 0.3;
const TAG_FLY = 1;
/** Seconds (at 1×) a picked label takes to grow its card before flying. */
const TAG_FADE = 0.45;
/** Seconds (at 1×) the camera takes to zoom onto the three picked buckets. */
const ZOOM = 1.2;
/** Share of the free area the three zoomed buckets fill. */
const ZOOM_FILL = 0.92;
/** Room kept free at the bottom for the multiplication panel. */
const FORMULA_SPACE = 76;

// --- math helpers ------------------------------------------------------------

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const lerp = (a: number, b: number, p: number) => a + (b - a) * p;
const ease = (p: number) => (p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2);
const progress = (t: number, start: number, end: number) => clamp((t - start) / (end - start), 0, 1);
const lerpRect = (a: Rect, b: Rect, p: number): Rect => ({
  x: lerp(a.x, b.x, p),
  y: lerp(a.y, b.y, p),
  w: lerp(a.w, b.w, p),
  h: lerp(a.h, b.h, p),
});
/** Any CSS colour as [r, g, b], using the canvas to normalise it. */
function rgb(ctx: CanvasRenderingContext2D, color: string): [number, number, number] {
  ctx.fillStyle = "#000";
  ctx.fillStyle = color;
  const c = String(ctx.fillStyle);
  if (c.startsWith("#")) return [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)) as [number, number, number];
  const [r = 0, g = 0, b = 0] = c.match(/[\d.]+/g)?.map(Number) ?? [];
  return [r, g, b];
}

function mixColor(ctx: CanvasRenderingContext2D, a: string, b: string, p: number) {
  const ca = rgb(ctx, a);
  const cb = rgb(ctx, b);
  return `rgb(${ca.map((v, i) => Math.round(lerp(v, cb[i]!, p))).join(" ")})`;
}

// --- schedule ------------------------------------------------------------------

interface Schedule {
  spawn: number;
  fly: number;
  accStart: number;
  accEnd: number;
  sortStart: number;
  pickStart: number;
  zoomStart: number;
  zoomEnd: number;
  mulStart: number;
  mulEnd: number;
  resultEnd: number;
  duration: number;
  spawnAt(i: number): number;
}

function createSchedule(count: number, pace: Pace): Schedule {
  const accStart = 1;
  const accEnd = accStart + (count - 1) * pace.spawn + pace.fly;
  const sortStart = accEnd + 0.8;
  const pickStart = sortStart + SORT + 0.5;
  const zoomStart = pickStart + 0.4;
  const zoomEnd = zoomStart + ZOOM;
  const mulStart = zoomEnd + 0.4;
  const mulEnd = mulStart + 2 * TAG_STAGGER + TAG_FADE + TAG_FLY;
  const resultEnd = mulEnd + 0.8;
  return {
    spawn: pace.spawn,
    fly: pace.fly,
    accStart,
    accEnd,
    sortStart,
    pickStart,
    zoomStart,
    zoomEnd,
    mulStart,
    mulEnd,
    resultEnd,
    duration: resultEnd + 1.5,
    spawnAt: (i) => accStart + i * pace.spawn,
  };
}

// --- layout --------------------------------------------------------------------

interface Grid {
  x: number;
  y: number;
  cols: number;
  cellW: number;
  cellH: number;
  boxW: number;
  boxH: number;
  gap: number;
  labelH: number;
  labelFont: number;
  maxCount: number;
}

/** Picks the column count that gives the biggest boxes for this many buckets. */
function fitGrid(buckets: number, maxCount: number, area: Rect): Grid {
  let best: (Grid & { score: number }) | undefined;

  for (let cols = 1; cols <= buckets; cols++) {
    const rows = Math.ceil(buckets / cols);
    const cw = area.w / cols;
    const ch = area.h / rows;
    if (cw < 16) break;

    // Tiny cells get tiny labels: they only become readable once zoomed in.
    const labelFont = clamp(cw / 4.5, 5, 14);
    const tiny = labelFont < 8;
    const labelH = labelFont + (tiny ? 3 : 6);
    const slot = (ch - labelH - (tiny ? 4 : 8)) / maxCount;
    const gap = slot >= 8 ? 2 : slot >= 3 ? 1 : 0;
    const boxH = Math.min(34, slot - gap);
    const boxW = Math.min(76, cw - 8);
    if (boxH < 0.75) continue;

    // On ties, more columns wins: fewer rows reads better.
    const score = Math.min(boxH, boxW / 2.5);
    if (best && score < best.score) continue;

    const cellW = Math.min(cw, boxW + 24);
    const cellH = Math.min(ch, maxCount * (boxH + gap) + labelH + 10);
    best = {
      score,
      x: area.x + (area.w - cols * cellW) / 2,
      y: area.y + (area.h - rows * cellH) / 2,
      cols,
      cellW,
      cellH,
      boxW,
      boxH,
      gap,
      labelH,
      labelFont,
      maxCount,
    };
  }

  if (!best) throw new Error("Canvas too small for this many buckets");
  return best;
}

function cellRect(grid: Grid, index: number): Rect {
  return {
    x: grid.x + (index % grid.cols) * grid.cellW,
    y: grid.y + Math.floor(index / grid.cols) * grid.cellH,
    w: grid.cellW,
    h: grid.cellH,
  };
}

function baseY(grid: Grid, cell: Rect) {
  return cell.y + cell.h - grid.labelH;
}

function slotRect(grid: Grid, cell: Rect, slot: number): Rect {
  const step = grid.boxH + grid.gap;
  return {
    x: cell.x + (cell.w - grid.boxW) / 2,
    y: baseY(grid, cell) - 3 - (slot + 1) * step + grid.gap,
    w: grid.boxW,
    h: grid.boxH,
  };
}

function labelRect(grid: Grid, cell: Rect): Rect {
  return { x: cell.x, y: baseY(grid, cell), w: cell.w, h: grid.labelH };
}

// --- camera --------------------------------------------------------------------

/** Zoom target: the cells the three picked buckets occupy once sorted. */
interface Zoom {
  /** World point that ends up in the middle of the view. */
  focusX: number;
  focusY: number;
  /** Middle of the area the zoomed buckets are framed in. */
  viewX: number;
  viewY: number;
  scale: number;
}

interface Camera {
  /** 0 before zooming, 1 fully zoomed. */
  p: number;
  scale: number;
  /** World point drawn at (viewX, viewY). */
  cx: number;
  cy: number;
  viewX: number;
  viewY: number;
}

function fitZoom(grid: Grid, picked: number, view: Rect): Zoom {
  const cells = Array.from({ length: picked }, (_, rank) => cellRect(grid, rank));
  const left = Math.min(...cells.map((c) => c.x));
  const top = Math.min(...cells.map((c) => c.y));
  const right = Math.max(...cells.map((c) => c.x + c.w));
  const bottom = Math.max(...cells.map((c) => c.y + c.h));
  const scale = Math.max(1, ZOOM_FILL * Math.min(view.w / (right - left), view.h / (bottom - top)));
  return {
    focusX: (left + right) / 2,
    focusY: (top + bottom) / 2,
    viewX: view.x + view.w / 2,
    viewY: view.y + view.h / 2,
    scale,
  };
}

function camera(scene: Scene, t: number): Camera {
  const { zoom, schedule } = scene;
  const p = ease(progress(t, schedule.zoomStart, schedule.zoomEnd));
  // Geometric interpolation keeps the zoom speed visually constant.
  const scale = zoom.scale ** p;
  // The picked buckets travel in a straight line on screen, from where they
  // are to the middle of the view, while they grow. Moving the camera centre
  // linearly in world space instead would zoom into the middle first and push
  // them towards the edge before bringing them back.
  const focusScreenX = lerp(zoom.focusX, zoom.viewX, p);
  const focusScreenY = lerp(zoom.focusY, zoom.viewY, p);
  return {
    p,
    scale,
    cx: zoom.focusX - (focusScreenX - zoom.viewX) / scale,
    cy: zoom.focusY - (focusScreenY - zoom.viewY) / scale,
    viewX: zoom.viewX,
    viewY: zoom.viewY,
  };
}

function toScreen(cam: Camera, rect: Rect): Rect {
  return {
    x: (rect.x - cam.cx) * cam.scale + cam.viewX,
    y: (rect.y - cam.cy) * cam.scale + cam.viewY,
    w: rect.w * cam.scale,
    h: rect.h * cam.scale,
  };
}

// --- drawing -------------------------------------------------------------------

interface Theme {
  surface: string;
  border: string;
  text: string;
  muted: string;
  /** Blueprint ink: outlines, highlights and solid boxes. */
  accent: string;
  /** Text drawn on top of the accent. */
  onAccent: string;
  /** Faint ink, for boxes still waiting on the tape. */
  inkSoft: string;
  /** Ink wash, the fill of counted boxes. */
  inkTint: string;
  /** Between wash and ink: counted boxes too small to outline. */
  inkMid: string;
  font: string;
}

function readTheme(canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D): Theme {
  const styles = getComputedStyle(canvas);
  const v = (name: string, fallback: string) => styles.getPropertyValue(name).trim() || fallback;
  const accent = v("--accent", "#2b45f5");
  const inkTint = v("--ink-tint", "#edf0ff");
  return {
    surface: v("--surface", "#ffffff"),
    border: v("--border", "#ebe9f2"),
    text: v("--text", "#1e1b2e"),
    muted: v("--muted", "#625e75"),
    accent,
    onAccent: v("--on-accent", "#ffffff"),
    inkSoft: v("--ink-soft", "#c3ccff"),
    inkTint,
    inkMid: mixColor(ctx, inkTint, accent, 0.45),
    font: styles.fontFamily || "monospace",
  };
}

interface Scene {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  theme: Theme;
  model: Day1Model;
  part: Part;
  schedule: Schedule;
  grid: Grid;
  zoom: Zoom;
  tape: Rect & { pitch: number };
  /** For each bucket: indices of the input numbers in it, bottom to top. */
  members: number[][];
  /** Camera zoom of the frame being drawn, so outlines keep their on-screen width. */
  lineScale: number;
  status(text: string): void;
}

type BoxStyle = "queued" | "counted";

/**
 * One number as a box. `heat` (0 to 1) blends a counted box towards solid ink:
 * 1 while flying, cooling down right after it lands.
 */
function drawBox(scene: Scene, rect: Rect, value: number, style: BoxStyle, heat = 0, alpha = 1) {
  const { ctx, theme } = scene;
  if (alpha <= 0) return;
  ctx.globalAlpha = alpha;
  const radius = Math.min(1.5, rect.h / 4);

  // Too small for an outline and a number: a flat ink block reads better.
  if (rect.h < 7 || rect.w < 12) {
    ctx.fillStyle = heat > 0 ? theme.accent : style === "queued" ? theme.inkSoft : theme.inkMid;
    ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
    ctx.globalAlpha = 1;
    return;
  }

  const base = style === "queued" ? theme.surface : theme.inkTint;
  ctx.fillStyle = heat <= 0 ? base : heat >= 1 ? theme.accent : mixColor(ctx, base, theme.accent, heat);
  ctx.beginPath();
  ctx.roundRect(rect.x, rect.y, rect.w, rect.h, radius);
  ctx.fill();
  ctx.strokeStyle = style === "queued" && heat <= 0 ? theme.inkSoft : theme.accent;
  ctx.lineWidth = 1 / scene.lineScale;
  ctx.stroke();

  if (rect.h >= 13 && rect.w >= 24) {
    ctx.fillStyle = heat <= 0 ? theme.text : heat >= 1 ? theme.onAccent : mixColor(ctx, theme.text, theme.onAccent, heat);
    ctx.font = `500 ${Math.min(13, rect.h * 0.5)}px ${theme.font}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(value), rect.x + rect.w / 2, rect.y + rect.h / 2 + 1);
  }
  ctx.globalAlpha = 1;
}

/** How many distinct numbers the map holds, top right. */
function drawCounter(scene: Scene, distinct: number) {
  const { ctx, theme, width, tape } = scene;
  ctx.fillStyle = theme.muted;
  ctx.font = `11px ${theme.font}`;
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  ctx.fillText(`${distinct} DISTINCT`, width - PAD, tape.y + tape.h / 2);
}

/** Upcoming numbers waiting on the tape; the head is where boxes take off. */
function drawTape(scene: Scene, t: number) {
  const { ctx, theme, tape, model, schedule, width } = scene;
  const k = (t - schedule.accStart) / schedule.spawn;

  ctx.fillStyle = theme.muted;
  ctx.font = `11px ${theme.font}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText("INPUT →", PAD, tape.y + tape.h / 2);

  ctx.strokeStyle = theme.inkSoft;
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 4]);
  ctx.strokeRect(tape.x - 3, tape.y - 3, tape.w + 6, tape.h + 6);
  ctx.setLineDash([]);

  // Leave room on the right for the distinct counter.
  const end = width - PAD - 96;
  const first = Math.max(0, Math.floor(k) + 1);
  for (let j = first; j < model.numbers.length; j++) {
    const x = tape.x + (j - k) * tape.pitch;
    if (x > end) break;
    const fade = clamp((end - x) / (tape.pitch * 3), 0, 1);
    drawBox(scene, { x, y: tape.y, w: tape.w, h: tape.h }, model.numbers[j]!, "queued", 0, fade);
  }
}

function drawBucket(
  scene: Scene,
  t: number,
  cell: Rect,
  bucket: number,
  count: number,
  style: { alpha: number; flash: boolean; picked: number; scale: number; hideLabel: boolean },
) {
  const { ctx, theme, grid, model, schedule, members } = scene;
  const { value } = model.buckets[bucket]!;
  const top = slotRect(grid, cell, grid.maxCount - 1).y - 3;
  const bottom = baseY(grid, cell);
  const left = cell.x + (cell.w - grid.boxW) / 2 - 3;
  const right = left + grid.boxW + 6;

  ctx.globalAlpha = style.alpha;
  ctx.strokeStyle = theme.accent;
  // Divided by the camera zoom so borders keep their on-screen thickness.
  ctx.lineWidth = (1 + style.picked) / style.scale;
  ctx.beginPath();
  ctx.moveTo(left, top);
  ctx.lineTo(left, bottom);
  ctx.lineTo(right, bottom);
  ctx.lineTo(right, top);
  ctx.stroke();
  ctx.lineWidth = 1;

  for (let slot = 0; slot < count; slot++) {
    const landedAt = schedule.spawnAt(members[bucket]![slot]!) + schedule.fly;
    const heat = clamp(1 - (t - landedAt) / LAND_GLOW, 0, 1);
    drawBox(scene, slotRect(grid, cell, slot), value, "counted", heat, style.alpha);
  }

  if (style.hideLabel) return;
  const label = labelRect(grid, cell);
  ctx.globalAlpha = style.alpha;
  ctx.fillStyle = style.picked > 0 || style.flash ? theme.accent : theme.muted;
  ctx.font = `${style.picked > 0 ? "700 " : ""}${grid.labelFont}px ${theme.font}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(String(value), label.x + label.w / 2, label.y + label.h / 2 + 1);
  ctx.globalAlpha = 1;
}

/** Where bucket `b` is drawn at time `t` (moves to its sorted cell while sorting). */
function bucketCell(scene: Scene, b: number, t: number): Rect {
  const { grid, model, schedule } = scene;
  const from = cellRect(grid, b);
  if (t <= schedule.sortStart) return from;
  const rank = model.rankOf[b]!;
  const delay = (rank / Math.max(1, model.buckets.length - 1)) * SORT * 0.45;
  const p = ease(progress(t, schedule.sortStart + delay, schedule.sortStart + delay + SORT * 0.55));
  return lerpRect(from, cellRect(grid, rank), p);
}

/** When the `j`-th picked label starts growing its card, and when it takes off. */
function tagTimes(schedule: Schedule, j: number) {
  const fadeStart = schedule.mulStart + j * TAG_STAGGER;
  return { fadeStart, flyStart: fadeStart + TAG_FADE };
}

/**
 * A picked number on its way to the formula. It starts as an exact copy of the
 * bucket label (same place, size, weight and colour); its card fades in behind
 * it (`fade`) and only then it flies (`fly`), scaling text and card together.
 */
function drawTag(
  scene: Scene,
  value: number,
  label: Rect,
  cam: Camera,
  target: Rect,
  fade: number,
  fly: number,
) {
  const { ctx, theme, grid } = scene;
  const text = String(value);
  const startFont = grid.labelFont * cam.scale;

  // The card hugs the label text, so the number is always fully inside it.
  ctx.font = `700 ${startFont}px ${theme.font}`;
  const startW = ctx.measureText(text).width + startFont * 0.5;
  const start: Rect = { x: label.x + (label.w - startW) / 2, y: label.y, w: startW, h: label.h };
  const rect = lerpRect(start, target, fly);
  rect.y -= Math.sin(Math.PI * fly) * ARC;

  if (fade > 0) {
    ctx.globalAlpha = fade;
    ctx.fillStyle = theme.accent;
    ctx.beginPath();
    ctx.roundRect(rect.x, rect.y, rect.w, rect.h, Math.min(lerp(4 * cam.scale, 4, fly), rect.h / 3));
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  // One text whose colour slides from the label's accent to the card's ink.
  const fontSize = lerp(startFont, Math.min(14, target.h * 0.55), fly);
  ctx.font = `700 ${fontSize}px ${theme.font}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = mixColor(ctx, theme.accent, theme.onAccent, ease(fade));
  ctx.fillText(text, rect.x + rect.w / 2, rect.y + rect.h / 2 + lerp(cam.scale, 1, fly));
}

function drawFormula(scene: Scene, t: number, cam: Camera) {
  const { ctx, theme, model, schedule, width, height, grid } = scene;
  const panelAlpha = progress(t, schedule.mulStart - 0.3, schedule.mulStart);
  if (panelAlpha <= 0) return;

  const tagH = 34;
  const tagW = 64;
  const opW = 32;
  const result = model.product.toLocaleString("en-US");
  ctx.font = `700 20px ${theme.font}`;
  const resultW = ctx.measureText(result).width;
  const total = 3 * tagW + 3 * opW + resultW;
  const x0 = (width - total) / 2;
  const y = height - PAD - tagH - 12;

  ctx.globalAlpha = panelAlpha * 0.92;
  ctx.fillStyle = theme.surface;
  ctx.strokeStyle = theme.border;
  ctx.beginPath();
  ctx.roundRect(x0 - 20, y - 12, total + 40, tagH + 24, 10);
  ctx.fill();
  ctx.stroke();
  ctx.globalAlpha = 1;

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  model.picked.forEach((b, j) => {
    const { fadeStart, flyStart } = tagTimes(schedule, j);
    const fade = progress(t, fadeStart, flyStart);
    if (fade <= 0) return;
    const p = ease(progress(t, flyStart, flyStart + TAG_FLY));

    const target: Rect = { x: x0 + j * (tagW + opW), y, w: tagW, h: tagH };
    const label = toScreen(cam, labelRect(grid, bucketCell(scene, b, t)));
    drawTag(scene, model.buckets[b]!.value, label, cam, target, fade, p);

    if (p >= 1) {
      ctx.fillStyle = theme.muted;
      ctx.font = `20px ${theme.font}`;
      const op = j < 2 ? "×" : "=";
      ctx.fillText(op, target.x + tagW + opW / 2, y + tagH / 2);
    }
  });

  const resultAlpha = progress(t, schedule.mulEnd, schedule.resultEnd);
  if (resultAlpha > 0) {
    ctx.globalAlpha = resultAlpha;
    ctx.fillStyle = theme.accent;
    ctx.font = `700 20px ${theme.font}`;
    ctx.textAlign = "left";
    ctx.fillText(result, x0 + 3 * (tagW + opW), y + tagH / 2 + 1);
    ctx.globalAlpha = 1;
  }
}

function draw(scene: Scene, t: number) {
  const { ctx, width, height, model, schedule, grid, tape } = scene;
  const { spawn: pace, fly } = schedule;
  const n = model.numbers.length;
  const spawned = clamp(Math.floor((t - schedule.accStart) / pace) + 1, 0, n);
  const landed = clamp(Math.floor((t - schedule.accStart - fly) / pace) + 1, 0, n);

  // Bucket contents and which buckets just received a box.
  const counts = new Array<number>(model.buckets.length).fill(0);
  for (let i = 0; i < landed; i++) counts[model.bucketOf[i]!]!++;
  const flashing = new Set<number>();
  for (let i = landed - 1; i >= 0 && t - (schedule.spawnAt(i) + fly) < 0.3; i--) {
    flashing.add(model.bucketOf[i]!);
  }
  const distinct = counts.reduce((sum, c) => sum + (c > 0 ? 1 : 0), 0);

  ctx.clearRect(0, 0, width, height);
  scene.lineScale = 1;
  drawCounter(scene, distinct);
  drawTape(scene, t);

  // `.slice(0, 3)`: highlight the picked buckets, then zoom onto them while
  // the others fade away completely.
  const cam = camera(scene, t);
  scene.lineScale = cam.scale;
  if (cam.p > 0) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, GRID_TOP - 8, width, height - GRID_TOP + 8);
    ctx.clip();
    ctx.translate(cam.viewX, cam.viewY);
    ctx.scale(cam.scale, cam.scale);
    ctx.translate(-cam.cx, -cam.cy);
  }

  // Buckets appear when their first box takes off.
  const dim = progress(t, schedule.pickStart, schedule.pickStart + 0.6);
  const pickedRank = (b: number) => (model.rankOf[b]! < 3 ? dim : 0);
  model.buckets.forEach((_, b) => {
    const firstSpawn = schedule.spawnAt(model.firstOf[b]!);
    const appear = progress(t, firstSpawn, firstSpawn + 0.3);
    if (appear <= 0) return;
    const picked = pickedRank(b);
    const alpha = appear * (picked > 0 ? 1 : (1 - 0.75 * dim) * (1 - cam.p));
    if (alpha <= 0) return;
    // While its card fades in, the tag stands exactly on the label and replaces it.
    const rank = model.rankOf[b]!;
    const tag = rank < 3 ? tagTimes(schedule, rank) : undefined;
    const hideLabel = tag !== undefined && t > tag.fadeStart && t < tag.flyStart;
    drawBucket(scene, t, bucketCell(scene, b, t), b, counts[b]!, {
      alpha,
      scale: cam.scale,
      hideLabel,
      flash: flashing.has(b),
      picked,
    });
  });

  if (cam.p > 0) ctx.restore();
  scene.lineScale = 1;

  // Boxes in the air, from the tape head to their slot.
  for (let i = landed; i < spawned; i++) {
    const start = schedule.spawnAt(i);
    const p = ease(progress(t, start, start + fly));
    const b = model.bucketOf[i]!;
    const target = slotRect(grid, cellRect(grid, b), model.slotOf[i]!);
    const rect = lerpRect({ x: tape.x, y: tape.y, w: tape.w, h: tape.h }, target, p);
    rect.y -= Math.sin(Math.PI * p) * ARC;
    drawBox(scene, rect, model.numbers[i]!, "counted", 1);
  }

  drawFormula(scene, t, cam);

  scene.status(statusAt(model, schedule, t, landed));
}

/** Status line for the current phase, one message per chapter. */
function statusAt(model: Day1Model, schedule: Schedule, t: number, landed: number): string {
  const values = model.buckets.length;
  if (t < schedule.accEnd) return `${landed} / ${model.numbers.length} numbers`;
  if (t < schedule.pickStart) return `Sorting ${values} values by count`;
  if (t < schedule.mulStart) return `Picked 3 of ${values} values`;
  if (t < schedule.mulEnd) return "Multiplying";
  return `Answer: ${model.product.toLocaleString("en-US")}`;
}

// --- player chapters and code trace ------------------------------------------

function chapters(schedule: Schedule): Chapter[] {
  return [
    { label: "Count", start: 0 },
    { label: "Sort", start: schedule.sortStart },
    { label: "Pick 3", start: schedule.pickStart },
    { label: "Multiply", start: schedule.mulStart },
  ];
}

/** Number of buckets created by the first `count` input numbers (`firstOf` is increasing). */
function bucketsAfter(model: Day1Model, count: number): number {
  let lo = 0;
  let hi = model.firstOf.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (model.firstOf[mid]! < count) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/**
 * How a solution file names its steps: the text of the line running each one
 * (matched with `includes`) and the variables it shows. Every version counts,
 * sorts and multiplies the same way, so they share the animation and only the
 * code trace differs.
 */
interface CodeLines {
  /** Before the first number is counted. */
  start: string;
  /** Counting a number seen for the first time. */
  first: string;
  /** Counting a number seen before. */
  again: string;
  sort: string;
  pick: string;
  multiply: string;
  print: string;
  /** The number being counted, its count so far and the map, as the code names them. */
  num: string;
  current: string;
  size: string;
  /**
   * The map only exists once counting is over (Joel's `collect` returns it):
   * no count so far nor growing size while counting, just the line.
   */
  mapAfterCounting?: true;
  /** The three picked entries and the answer (none when the code never multiplies). */
  picked: string;
  answer?: string;
}

/**
 * The lines of `day1-1-aleix.ts` / `day1-2-aleix.ts`, or of an alternative: "arnau" is
 * Arnau's `day1-1-arnau.ts`, "joel" Joel's `day1-1-joel.java`, "reference" the
 * reference `day1-1-reference.ts` (and their `-2` twins).
 */
// The team's two parts share their line texts: only the comparator differs.
export function codeLines(part: Part, variant?: string): CodeLines {
  // The reference: both parts count the same way, then sort the other way round.
  if (variant === "reference") {
    const [sorter, picked] = part === 1 ? ["mostCommonFirst", "mostCommon"] : ["leastCommonFirst", "leastCommon"];
    return {
      start: "const counts = countIds(",
      first: "counts.set(id, (counts.get(id) ?? 0) + 1)",
      again: "counts.set(id, (counts.get(id) ?? 0) + 1)",
      sort: ".sort(([, a], [, b])",
      pick: `${sorter}(counts).slice(0, 3)`,
      multiply: "entries.reduce(",
      print: `console.log(productOfIds(${picked}))`,
      num: "id",
      current: "counts.get(id)",
      size: "counts.size",
      picked,
      answer: `productOfIds(${picked})`,
    };
  }
  if (variant === "arnau") {
    return {
      start: "var arr = file.split",
      first: "else resArr.set(b, 1)",
      again: "resArr.set(b, resArr.get(b)! + 1)",
      sort: ".sort((a, b)",
      pick: "var res =",
      multiply: "var res =",
      print: "console.log(res)",
      num: "b",
      current: "resArr.get(b)",
      size: "resArr.size",
      picked: "resArrSorted (first 3)",
      answer: "res",
    };
  }
  // Joel's Java method: it counts with a stream and returns the three entries;
  // the multiplying happens outside it, so the last steps stay on its return
  // and no product is shown. `counts` is only assigned once `collect` is
  // done, so while counting only the stream's `line` exists.
  if (variant === "joel") {
    return {
      start: "try (Stream<String> lines",
      first: "Collectors.counting()",
      again: "Collectors.counting()",
      sort: ".sorted(",
      pick: ".limit(3)",
      multiply: "Collectors.toList()",
      print: "Collectors.toList()",
      num: "line",
      current: "counts.get(line)",
      size: "counts.size()",
      mapAfterCounting: true,
      picked: "limit(3)",
    };
  }
  return {
    start: "const allList",
    first: "frequencies.set(num, 1)",
    again: "frequencies.set(num, current + 1)",
    sort: "toSorted",
    pick: "slice(0, 3)",
    multiply: "const mult",
    print: "console.log(mult)",
    num: "num",
    current: "current",
    size: "frequencies.size",
    picked: "arrayEntries",
    answer: "mult",
  };
}

/**
 * Which line of the solution file is running at `t`. While counting, the
 * loop is on the number that just took off.
 */
function trace(model: Day1Model, schedule: Schedule, code: CodeLines, t: number): Trace {
  const values = (buckets: number[]) => `[${buckets.map((b) => model.buckets[b]!.value).join(", ")}]`;
  const n = model.numbers.length;

  if (t < schedule.sortStart) {
    const spawned = clamp(Math.floor((t - schedule.accStart) / schedule.spawn) + 1, 0, n);
    if (spawned === 0) return { line: code.start };
    const i = spawned - 1;
    const slot = model.slotOf[i]!;
    const vars: Record<string, string | number> = { [code.num]: model.numbers[i]! };
    if (!code.mapAfterCounting) {
      vars[code.current] = slot === 0 ? "undefined" : slot;
      vars[code.size] = bucketsAfter(model, spawned);
    }
    return { line: slot === 0 ? code.first : code.again, vars };
  }
  if (t < schedule.pickStart) {
    return { line: code.sort, vars: { [code.size]: model.buckets.length } };
  }
  if (t < schedule.mulStart) {
    return { line: code.pick, vars: { [code.picked]: values(model.picked) } };
  }
  const vars: Record<string, string | number> = { [code.picked]: values(model.picked) };
  if (t < schedule.resultEnd) {
    if (code.answer && t >= schedule.mulEnd) vars[code.answer] = model.product;
    return { line: code.multiply, vars };
  }
  // A method that only returns the entries keeps showing them on its return.
  return { line: code.print, vars: code.answer ? { [code.answer]: model.product } : vars };
}

// --- sound -----------------------------------------------------------------------

/**
 * Highest degree of F# major pentatonic a landing coin reaches (A#6, see
 * `scaleStep`), so tall stacks never get shrill.
 */
const TOP_DEGREE = 8;
/** Clicks of the "reel" while the buckets sort; they slow down like a reel stopping. */
const REEL_TICKS = 18;

function soundCues(model: Day1Model, schedule: Schedule, cols: number): SoundCue[] {
  const cues: SoundCue[] = [];
  // Coins land on the side of the canvas their bucket is on.
  const panOf = (b: number) => (cols > 1 ? ((b % cols) / (cols - 1)) * 1.2 - 0.6 : 0);

  model.numbers.forEach((_, i) => {
    const start = schedule.spawnAt(i);
    const b = model.bucketOf[i]!;
    const slot = model.slotOf[i]!;
    cues.push({ at: start, sound: "pop", gain: 0.45, pan: -0.6, pitch: scaleStep(i % 3) });
    cues.push({
      at: start + schedule.fly,
      sound: "coin",
      gain: 0.9,
      pan: panOf(b),
      // The higher the stack, the higher the coin: one scale degree per slot.
      pitch: scaleStep(Math.min(slot, TOP_DEGREE)),
    });
  });

  cues.push({ at: schedule.sortStart, sound: "whoosh", duration: 0.6, gain: 0.6 });
  for (let k = 0; k < REEL_TICKS; k++) {
    const p = k / (REEL_TICKS - 1);
    cues.push({ at: schedule.sortStart + SORT * p ** 1.8, sound: "tick", gain: 0.7, pitch: scaleStep(-Math.floor(p * 3)), pan: k % 2 ? 0.25 : -0.25 });
  }

  // `.slice(0, 3)`: the picked buckets light up while a reverse swell sucks
  // in and snaps shut right as the camera starts zooming onto them.
  cues.push({ at: schedule.pickStart, sound: "lock", duration: schedule.zoomStart - schedule.pickStart });
  cues.push({ at: schedule.zoomStart, sound: "whoosh", duration: ZOOM, gain: 0.8 });

  // The three tags fly into the formula while the tension builds.
  cues.push({ at: schedule.mulStart, sound: "riser", duration: schedule.mulEnd - schedule.mulStart, gain: 0.9 });
  model.picked.forEach((_, j) => {
    const { flyStart } = tagTimes(schedule, j);
    cues.push({ at: flyStart, sound: "pop", pitch: scaleStep(1 + j), gain: 0.6 });
    // C#6, D#6, then home on F#6.
    cues.push({ at: flyStart + TAG_FLY, sound: "coin", pitch: scaleStep(3 + j), gain: 0.8 });
  });

  cues.push({ at: schedule.mulEnd, sound: "boom" });
  cues.push({ at: schedule.mulEnd, sound: "jackpot", gain: 0.9 });
  return cues;
}

// --- entry point -----------------------------------------------------------------

/** Everything in the scene that depends on the canvas size. */
function layout(model: Day1Model, width: number, height: number) {
  const grid = fitGrid(model.buckets.length, model.maxCount, {
    x: PAD,
    y: GRID_TOP,
    w: width - 2 * PAD,
    h: height - GRID_TOP - PAD,
  });
  const zoom = fitZoom(grid, model.picked.length, {
    x: PAD,
    y: GRID_TOP,
    w: width - 2 * PAD,
    h: height - GRID_TOP - PAD - FORMULA_SPACE,
  });
  return { width, height, grid, zoom };
}

/** "15 numbers", "2,000 numbers": how many numbers an input holds. */
function countLabel(input: string): string {
  return `${parseNumbers(input).length.toLocaleString("en-US")} numbers`;
}

export default defineVisualization({
  options: [
    {
      id: "version",
      label: "Input",
      choices: [
        { value: "small", label: `Sample · ${countLabel(sample)}` },
        { value: "full", label: (input) => `${input.name} · ${countLabel(input.text)}`, needsInput: true },
      ],
    },
  ],

  run({ canvas, ctx, width, height, input, part, variant, options, play, status, onResize, onThemeChange }) {
    const version: Version = options.version === "full" ? "full" : "small";
    const numbers = parseNumbers(version === "small" ? sample : input);
    if (numbers.length === 0) {
      status("No numbers found in the input");
      return;
    }

    const model = solve(numbers, part, variant);
    const code = codeLines(part, variant);
    const pace = PACES[version];
    const schedule = createSchedule(numbers.length, pace);
    const tapeBox = version === "small" ? { w: 52, h: 30 } : { w: 40, h: 24 };
    const tapeX = PAD + 64;

    const sized = layout(model, width, height);
    const scene: Scene = {
      ctx,
      theme: readTheme(canvas, ctx),
      model,
      part,
      schedule,
      ...sized,
      tape: { x: tapeX, y: TAPE_Y, w: tapeBox.w, h: tapeBox.h, pitch: tapeBox.w + 6 },
      members: model.buckets.map(() => []),
      lineScale: 1,
      status,
    };
    model.bucketOf.forEach((b, i) => scene.members[b]!.push(i));
    // Positions only depend on the size, so a resize just lays the scene out again.
    onResize((size) => Object.assign(scene, layout(model, size.width, size.height)));
    // Colours come from the page's CSS variables: read them again in the new theme.
    onThemeChange(() => (scene.theme = readTheme(canvas, ctx)));

    const timeline: Timeline = {
      duration: schedule.duration,
      draw: (t) => draw(scene, t),
      autoSpeed(t) {
        if (t < schedule.accStart || t > schedule.accEnd) return 1;
        const speedUp = pace.autoSpeed((t - schedule.accStart) / pace.spawn);
        return Math.min(speedUp, brake(schedule.accEnd - t));
      },
      chapters: chapters(schedule),
      trace: (t) => trace(model, schedule, code, t),
      cues: soundCues(model, schedule, sized.grid.cols),
    };
    play(timeline);
  },
});
