/**
 * Random day 7 inputs shaped like the real one (784 lines, 589 names):
 *
 * - SHOVEL sits on top of a tree of about 140 locations: 99 "is at" lines in
 *   all, about 40 of them its leaves, and about 100 offsets and betweens above
 *   them, so that the deepest chain under SHOVEL is 17 names long. Every name in
 *   that tree is defined once and used once (a tree, not a graph), as in the
 *   real input, so following SHOVEL down never meets a dead end.
 * - About 80 more workable locations in small trees of their own, nothing to do
 *   with SHOVEL. About 40 of them get one extra definition that can never be
 *   worked out (it leans on a name nobody defines), before or after the good one.
 * - About 365 dead names: every definition of theirs leans on a name nobody
 *   defines (about 300 such names), or on a dead name. Exactly one pair of them
 *   loops back on itself (X from Y, Y from X), far from SHOVEL.
 *
 * Workable coordinates are integers (a between's two ends are picked around its
 * point, symmetrically), "at" points fall in 15,100–19,050 × 13,480–17,500,
 * offsets are signed and within ±440 ("+0" or "-0" when zero). The lines are
 * shuffled. No trailing newline.
 */
import { defineGenerator } from "../../domain/input";

export const SHAPE = {
  goal: "SHOVEL",
  at: 99,
  /** Edges on the deepest chain from SHOVEL down to an "is at" (17 names). */
  depth: 16,
  /** SHOVEL's tree: betweens and offsets above its leaves (SHOVEL included). */
  treeBetween: { min: 36, max: 42 },
  treeOffset: { min: 56, max: 66 },
  /** Workable names outside SHOVEL's tree that get one extra, dead definition. */
  doubled: { min: 36, max: 46 },
  dead: { min: 355, max: 375 },
  undefined: { min: 285, max: 305 },
  maxOffset: 440,
  box: { x0: 15100, x1: 19050, y0: 13480, y1: 17500 },
} as const;

type Point = [number, number];

interface Node {
  name: string;
  kind: "at" | "between" | "offset";
  children: Node[];
  depth: number;
  point?: Point;
}

export default defineGenerator((rng) => {
  const used = new Set<string>([SHAPE.goal]);
  const fresh = () => {
    for (;;) {
      const length = rng.next() < 0.03 ? 1 : rng.int(2, 6);
      let name = "";
      for (let i = 0; i < length; i++) name += String.fromCharCode(65 + rng.int(0, 25));
      if (!used.has(name)) {
        used.add(name);
        return name;
      }
    }
  };
  const signed = (v: number) => (v < 0 ? `${v}` : v === 0 ? (rng.next() < 0.5 ? "-0" : "+0") : `+${v}`);
  const offsetText = (d: Point) => `${signed(d[0])},${signed(d[1])}`;
  const { box } = SHAPE;
  const inBox = (): Point => [rng.int(box.x0, box.x1), rng.int(box.y0, box.y1)];

  const lines: string[] = [];
  /** Workable names, every one after the names its definition uses. */
  const workable: string[] = [];

  /** A tree's shape: `internal` betweens and offsets, the deepest chain `spine` long. */
  function grow(root: Node, between: number, offset: number, spine: number, maxDepth: number) {
    const open: Node[] = [];
    const make = (node: Node) => {
      const kind = between > 0 && (offset === 0 || rng.next() < between / (between + offset)) ? "between" : "offset";
      if (kind === "between") between--;
      else offset--;
      node.kind = kind;
      node.children = Array.from({ length: kind === "between" ? 2 : 1 }, () => ({ name: fresh(), kind: "at" as const, children: [], depth: node.depth + 1 }));
      open.push(...node.children);
    };
    // The spine first: always open the deepest node.
    let tip = root;
    make(tip);
    for (let d = 1; d < spine; d++) {
      tip = tip.children[rng.int(0, tip.children.length - 1)]!;
      open.splice(open.indexOf(tip), 1);
      make(tip);
    }
    while (between + offset > 0) {
      const slots = open.filter((n) => n.depth < maxDepth);
      if (slots.length === 0) break;
      const node = slots[rng.int(0, slots.length - 1)]!;
      open.splice(open.indexOf(node), 1);
      make(node);
    }
  }

  /** Coordinates top-down (integers all the way), then the lines bottom-up. */
  function place(node: Node, at: Point) {
    node.point = at;
    if (node.kind === "offset") {
      const [x, y] = at;
      const d: Point = [
        rng.int(Math.max(-SHAPE.maxOffset, x - box.x1), Math.min(SHAPE.maxOffset, x - box.x0)),
        rng.int(Math.max(-SHAPE.maxOffset, y - box.y1), Math.min(SHAPE.maxOffset, y - box.y0)),
      ];
      place(node.children[0]!, [x - d[0], y - d[1]]);
      lines.push(`${node.name} is ${offsetText(d)} from ${node.children[0]!.name}`);
    } else if (node.kind === "between") {
      const [x, y] = at;
      const reach = (v: number, lo: number, hi: number) => Math.min(900, v - lo, hi - v);
      const ry = reach(y, box.y0, box.y1);
      // On a corner of the box there is no room: step one unit out (never seen in practice).
      const rx = Math.max(ry === 0 ? 1 : 0, reach(x, box.x0, box.x1));
      let dx = 0;
      let dy = 0;
      while (dx === 0 && dy === 0) [dx, dy] = [rng.int(-rx, rx), rng.int(-ry, ry)];
      const [a, b] = node.children as [Node, Node];
      place(a, [x + dx, y + dy]);
      place(b, [x - dx, y - dy]);
      lines.push(`${node.name} is between ${a.name} and ${b.name}`);
    } else {
      lines.push(`${node.name} is at ${at[0]},${at[1]}`);
    }
    workable.push(node.name);
  }

  // SHOVEL's tree.
  const shovel: Node = { name: SHAPE.goal, kind: "at", children: [], depth: 0 };
  const treeBetween = rng.int(SHAPE.treeBetween.min, SHAPE.treeBetween.max);
  grow(shovel, treeBetween, rng.int(SHAPE.treeOffset.min, SHAPE.treeOffset.max), SHAPE.depth, SHAPE.depth);
  place(shovel, inBox());
  const shovelTree = new Set(workable);
  let atLeft = SHAPE.at - lines.filter((l) => l.includes(" is at ")).length;

  // Small trees of their own with the rest of the "is at" lines.
  while (atLeft > 0) {
    const root: Node = { name: fresh(), kind: "at", children: [], depth: 0 };
    const r = rng.next();
    let internal = r < 0.55 ? 0 : r < 0.85 ? 1 : r < 0.96 ? 2 : 3;
    let between = 0;
    while (internal > 0 && between + 2 <= atLeft && rng.next() < 0.35) {
      between++;
      internal--;
    }
    if (between + internal > 0) grow(root, between, internal, 1, 3);
    atLeft -= between + 1;
    place(root, inBox());
  }

  // Names nobody defines, each used at least once before any repeats.
  const undefinedNames = Array.from({ length: rng.int(SHAPE.undefined.min, SHAPE.undefined.max) }, fresh);
  let nextUndefined = 0;
  const undefinedRef = () => (nextUndefined < undefinedNames.length ? undefinedNames[nextUndefined++]! : undefinedNames[rng.int(0, undefinedNames.length - 1)]!);
  const pickWorkable = (before = workable.length) => workable[rng.int(0, before - 1)]!;
  const deadOffset = (name: string, ref: string) => `${name} is ${offsetText([rng.int(-SHAPE.maxOffset, SHAPE.maxOffset), rng.int(-SHAPE.maxOffset, SHAPE.maxOffset)])} from ${ref}`;
  const deadBetween = (name: string, dead: string, other: string) => (rng.next() < 0.5 ? `${name} is between ${dead} and ${other}` : `${name} is between ${other} and ${dead}`);

  // A second, dead definition for some workable names outside SHOVEL's tree. It
  // only leans on undefined names and on workable names listed before it, so no loop.
  const outside = workable.map((name, i) => ({ name, i })).filter((w) => !shovelTree.has(w.name));
  for (const { name, i } of rng.shuffle(outside).slice(0, rng.int(SHAPE.doubled.min, SHAPE.doubled.max))) {
    if (rng.next() < 0.5 || i === 0) lines.push(deadOffset(name, undefinedRef()));
    else lines.push(deadBetween(name, undefinedRef(), rng.next() < 0.5 ? pickWorkable(i) : undefinedRef()));
  }

  // Dead names: each leans on an undefined name or an earlier dead one, so the
  // only loop is the pair at the start.
  const dead = Array.from({ length: rng.int(SHAPE.dead.min, SHAPE.dead.max) }, fresh);
  lines.push(deadOffset(dead[0]!, dead[1]!), deadOffset(dead[1]!, dead[0]!));
  const deadRef = (i: number) => (i < 2 || rng.next() < 0.75 ? undefinedRef() : dead[rng.int(0, i - 1)]!);
  const anyRef = (i: number, not: string) => {
    for (;;) {
      const ref = rng.next() < 0.4 ? pickWorkable() : deadRef(i);
      if (ref !== not) return ref;
    }
  };
  const deadDef = (name: string, i: number) => {
    if (rng.next() < 0.5) return deadOffset(name, deadRef(i));
    const ref = deadRef(i);
    return deadBetween(name, ref, anyRef(i, ref));
  };
  // As in the real input, about 39% of them are defined twice and 1.6% three times.
  const counts: number[] = dead.map((_, i) => (i < 2 ? 0 : 1));
  const others = rng.shuffle(Array.from({ length: dead.length - 2 }, (_, i) => i + 2));
  const twice = Math.round(dead.length * 0.388);
  const thrice = Math.round(dead.length * 0.016);
  others.slice(0, twice + thrice).forEach((i, k) => (counts[i] = k < thrice ? 3 : 2));
  dead.forEach((name, i) => {
    for (let k = 0; k < counts[i]!; k++) lines.push(deadDef(name, i));
  });

  return rng.shuffle(lines).join("\n");
});
