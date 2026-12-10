/**
 * Day 7, solved step by step the way each solution file does it, so the
 * visualization can replay any instant. Pure: no DOM.
 *
 * Every line names a location and defines it: `is at x,y`, `is dx,dy from B`
 * or `is between B and C`. A name may be defined several times, some
 * definitions lean on names nobody defines, and some on each other. The three
 * files go about it in two opposite directions:
 *
 * - `day7-1-aleix.ts` (`aleix`): reads every line into `locations`, a Map from
 *   each name to its list of `Action`s (closures, nothing worked out yet). Then
 *   `resolveRecipe` runs SHOVEL's actions in order until one returns a point.
 *   A between looks both names up (`null` if either isn't in `locations`),
 *   resolves the first and then the second (both, even when the first came back
 *   `null`) and returns the halfway point; an offset resolves its base. It is
 *   recursive and keeps nothing: a name used twice is resolved twice, and an
 *   "at" action splits its text again on every call.
 * - `day7-1-arnau.ts` (`arnau`): reads every line into `positions`, one
 *   `Instruction` per name with a list of position functions `posF`. Names a
 *   line uses get an empty `Instruction` (`fillIfEmpty`); an "at" line replaces
 *   the list with its point and sets `found`, and lines for a name already
 *   `found` are ignored. `getPosition` returns `posF[0]()` once `found`; else it
 *   `shift`s the first function, `push`es it back, runs it, stores the result
 *   as the only function and sets `found`. A between runs its second name
 *   first (`posBetween(insD.getPosition, insC.getPosition)`). A name with an
 *   empty list prints "MECORRO!" and returns (0,0), and whatever was built on
 *   it is cached as found.
 * - `day7-1-reference.ts` (`reference`): bottom-up. Reading the lines, each
 *   "at" is `learn`ed at once (pushed to `newlyKnown`), and every other rule
 *   `wait`s on the names it uses. Then it walks `newlyKnown` in order, applying
 *   each rule waiting on that name: a rule whose names are all `known` teaches
 *   its target. It stops as soon as SHOVEL is known.
 */

export type Point = readonly [number, number];
export type Kind = "at" | "between" | "offset";

export const GOAL = "SHOVEL";

/** One line of the input. */
export interface Def {
  /** Index of the line in the input. */
  line: number;
  name: string;
  kind: Kind;
  /** "at": the point. */
  at?: Point;
  /** "offset": the offset as written. */
  by?: Point;
  /** "between": [first, second]; "offset": [from]; "at": []. */
  refs: string[];
}

export interface Doc {
  lines: string[];
  defs: Def[];
  /** Each name's definitions in line order, names in order of first definition. */
  byName: Map<string, Def[]>;
  /** Where every name that can be worked out really is: what the drawing knows, not the code. */
  truth: Map<string, Point>;
}

export function parseDoc(text: string): Doc {
  const lines = text.split("\n");
  const defs: Def[] = [];
  const byName = new Map<string, Def[]>();
  lines.forEach((text, line) => {
    const [name, rest] = text.split(" is ") as [string, string | undefined];
    if (rest === undefined) return;
    let def: Def;
    if (rest.startsWith("at")) {
      const [x, y] = rest.split(" ")[1]!.split(",").map(Number) as [number, number];
      def = { line, name, kind: "at", at: [x, y], refs: [] };
    } else if (rest.startsWith("between")) {
      def = { line, name, kind: "between", refs: rest.replace("between ", "").split(" and ") };
    } else {
      const [vector, from] = rest.split(" from ") as [string, string];
      const [dx, dy] = vector.split(",").map(Number) as [number, number];
      def = { line, name, kind: "offset", by: [dx, dy], refs: [from] };
    }
    defs.push(def);
    const list = byName.get(name);
    if (list) list.push(def);
    else byName.set(name, [def]);
  });
  // Every name that can be worked out, bottom-up until nothing changes.
  const truth = new Map<string, Point>();
  for (const d of defs) if (d.kind === "at" && !truth.has(d.name)) truth.set(d.name, d.at!);
  for (let changed = true; changed; ) {
    changed = false;
    for (const d of defs) {
      if (d.kind === "at" || truth.has(d.name)) continue;
      const p = d.refs.map((r) => truth.get(r));
      if (p.some((q) => !q)) continue;
      truth.set(d.name, d.kind === "offset" ? [p[0]![0] + d.by![0], p[0]![1] + d.by![1]] : [(p[0]![0] + p[1]![0]) / 2, (p[0]![1] + p[1]![1]) / 2]);
      changed = true;
    }
  }
  return { lines, defs, byName, truth };
}

/** Steps past this are not replayed (a runaway recursion on a hand-made input). */
const MAX_STEPS = 200_000;
/** Deeper than this, the real code runs out of stack. */
const MAX_DEPTH = 2_000;
const STACK_ERROR = "RangeError: Maximum call stack size exceeded";

/** A location a step works out: what the drawing places, and the points it came from. */
export interface Placed {
  name: string;
  point: Point;
  def: Def;
  /** The points it was built on: the base of an offset, the two ends of a between. */
  from: Point[];
}

// --- Aleix: resolveRecipe -------------------------------------------------------

/** A `resolveRecipe` call under way: whose actions, which one is running, and what it waits on. */
export interface AleixFrame {
  name: string;
  /** Index of the action running (-1 before the first). */
  k: number;
  /** Which name the action is resolving: 1 for `point1` / `pointTo`, 2 for `point2`. */
  sub: 0 | 1 | 2;
  point1?: Point | null;
}

export type AleixOp =
  /** Reading a line into `locations` (a new list, or appended to the name's). */
  | "read"
  /** `resolveRecipe` is called on a name's actions. */
  | "call"
  /** `const res = action();` with action `k`. */
  | "try"
  /** A lookup in `locations` came back undefined: the action returns null. */
  | "missing"
  /** A name it resolved came back null: the action returns null. */
  | "null"
  /** The action returns a point. */
  | "value"
  /** `resolveRecipe` returns: the point (`if (res) return res;`) or null after the last action. */
  | "return";

export interface AleixStep {
  op: AleixOp;
  name: string;
  /** The action's index in the name's list, -1 when none. */
  k: number;
  def?: Def;
  /** The call stack, the running call last. */
  stack: readonly AleixFrame[];
  point?: Point | null;
  /** The name `locations.get` didn't find. */
  missing?: string;
  /** "read": whether the name had a list already. */
  appended?: boolean;
  placed?: Placed;
}

export interface AleixModel {
  kind: "aleix";
  steps: AleixStep[];
  answer: Point | null;
  error?: string;
}

export function aleix(doc: Doc): AleixModel {
  const steps: AleixStep[] = [];
  const seen = new Set<string>();
  for (const d of doc.defs) {
    steps.push({ op: "read", name: d.name, k: -1, def: d, stack: [], appended: seen.has(d.name) });
    seen.add(d.name);
  }
  const frames: AleixFrame[] = [];
  const snap = () => frames.map((f) => ({ ...f }));
  const push = (step: Omit<AleixStep, "stack">) => {
    if (steps.length >= MAX_STEPS) throw new Error("too many steps to replay");
    steps.push({ ...step, stack: snap() });
  };
  const resolve = (name: string): Point | null => {
    if (frames.length >= MAX_DEPTH) throw new Error(STACK_ERROR);
    const actions = doc.byName.get(name)!;
    const frame: AleixFrame = { name, k: -1, sub: 0 };
    frames.push(frame);
    push({ op: "call", name, k: -1 });
    for (let k = 0; k < actions.length; k++) {
      const def = actions[k]!;
      frame.k = k;
      frame.sub = 0;
      frame.point1 = undefined;
      push({ op: "try", name, k, def });
      let res: Point | null = null;
      if (def.kind === "at") {
        res = [def.at![0], def.at![1]];
        push({ op: "value", name, k, def, point: res, placed: { name, point: res, def, from: [] } });
      } else if (def.kind === "between") {
        const [id1, id2] = def.refs as [string, string];
        if (!doc.byName.has(id1) || !doc.byName.has(id2)) {
          push({ op: "missing", name, k, def, missing: doc.byName.has(id1) ? id2 : id1, point: null });
        } else {
          frame.sub = 1;
          const point1 = resolve(id1);
          frame.point1 = point1;
          frame.sub = 2;
          const point2 = resolve(id2);
          frame.sub = 0;
          if (!point1 || !point2) push({ op: "null", name, k, def, point: null });
          else {
            res = [point2[0] + (point1[0] - point2[0]) / 2, point2[1] + (point1[1] - point2[1]) / 2];
            push({ op: "value", name, k, def, point: res, placed: { name, point: res, def, from: [point1, point2] } });
          }
        }
      } else {
        const to = def.refs[0]!;
        if (!doc.byName.has(to)) push({ op: "missing", name, k, def, missing: to, point: null });
        else {
          frame.sub = 1;
          const pointTo = resolve(to);
          frame.sub = 0;
          if (!pointTo) push({ op: "null", name, k, def, point: null });
          else {
            res = [pointTo[0] + def.by![0], pointTo[1] + def.by![1]];
            push({ op: "value", name, k, def, point: res, placed: { name, point: res, def, from: [pointTo] } });
          }
        }
      }
      if (res) {
        push({ op: "return", name, k, def, point: res });
        frames.pop();
        return res;
      }
    }
    frame.k = -1;
    push({ op: "return", name, k: -1, point: null });
    frames.pop();
    return null;
  };
  try {
    // `locations.get(idToFind)!`: SHOVEL has to be in the input.
    if (!doc.byName.has(GOAL)) return { kind: "aleix", steps, answer: null, error: "TypeError: SHOVEL is not in locations" };
    return { kind: "aleix", steps, answer: resolve(GOAL) };
  } catch (e) {
    return { kind: "aleix", steps, answer: null, error: (e as Error).message };
  }
}

// --- Arnau: Instruction.getPosition --------------------------------------------------

/** A position function in a `posF` list. */
export type PosFn =
  /** `posAt(...)`: a point read from an "at" line, or a result stored by `getPosition`. */
  | { kind: "at"; point: Point; stored: boolean; line: number }
  /** `posFrom(insA.getPosition, pos)`. */
  | { kind: "from"; base: string; by: Point; line: number }
  /** `posBetween(insD.getPosition, insC.getPosition)`: `a` is the line's second name, run first. */
  | { kind: "between"; a: string; b: string; line: number };

export interface ArnauFrame {
  name: string;
  fn?: PosFn;
  /** Which function `auxF` is running: 1 for `posA` / `pos`, 2 for `posB`. */
  sub: 0 | 1 | 2;
}

export type ArnauEffect =
  /** `positions.set(name, new Instruction([posF], found))`. */
  | "new"
  /** An "at" on a known name: `aux.posF=[posF]; aux.found=true;`. */
  | "found"
  /** `else if (aux.found) return ...`: ignored. */
  | "ignored"
  /** `else aux.posF.push(posF);`. */
  | "push";

export type ArnauOp =
  | "read"
  /** `getPosition` is called. */
  | "get"
  /** `if(this.found) return this.posF[0]();`. */
  | "cached"
  /** `posF` is empty: prints MECORRO! and returns (0,0). */
  | "mecorro"
  /** `const auxF = this.posF.shift(); this.posF.push(auxF!);`. */
  | "shift"
  /** `const aux = auxF!();` returns. */
  | "value"
  /** `this.posF = [posAt(aux)]; this.found = true; return aux;`. */
  | "store";

export interface ArnauStep {
  op: ArnauOp;
  name: string;
  def?: Def;
  stack: readonly ArnauFrame[];
  fn?: PosFn;
  point?: Point;
  /** "read": what `addPosition` did, and the names `fillIfEmpty` created. */
  effect?: ArnauEffect;
  filled?: string[];
  /** "shift": the length of `posF`. */
  length?: number;
  placed?: Placed;
}

export interface ArnauModel {
  kind: "arnau";
  steps: ArnauStep[];
  answer: Point | null;
  /** The lines it prints: a MECORRO! for each empty list, then the answer. */
  mecorros: number;
  error?: string;
}

export function arnau(doc: Doc): ArnauModel {
  interface Ins {
    posF: PosFn[];
    found: boolean;
  }
  const positions = new Map<string, Ins>();
  const steps: ArnauStep[] = [];
  const addPosition = (name: string, posF: PosFn, found = false): ArnauEffect => {
    const aux = positions.get(name);
    if (!aux) {
      positions.set(name, { posF: [posF], found });
      return "new";
    }
    if (found) {
      aux.posF = [posF];
      aux.found = true;
      return "found";
    }
    if (aux.found) return "ignored";
    aux.posF.push(posF);
    return "push";
  };
  const fillIfEmpty = (name: string, filled: string[]) => {
    if (!positions.has(name)) {
      positions.set(name, { posF: [], found: false });
      filled.push(name);
    }
  };
  for (const d of doc.defs) {
    const filled: string[] = [];
    let effect: ArnauEffect;
    if (d.kind === "at") effect = addPosition(d.name, { kind: "at", point: d.at!, stored: false, line: d.line }, true);
    else if (d.kind === "offset") {
      fillIfEmpty(d.refs[0]!, filled);
      effect = addPosition(d.name, { kind: "from", base: d.refs[0]!, by: d.by!, line: d.line });
    } else {
      fillIfEmpty(d.refs[0]!, filled);
      fillIfEmpty(d.refs[1]!, filled);
      effect = addPosition(d.name, { kind: "between", a: d.refs[1]!, b: d.refs[0]!, line: d.line });
    }
    steps.push({ op: "read", name: d.name, def: d, stack: [], effect, filled });
  }

  const frames: ArnauFrame[] = [];
  let mecorros = 0;
  const push = (step: Omit<ArnauStep, "stack">) => {
    if (steps.length >= MAX_STEPS) throw new Error("too many steps to replay");
    steps.push({ ...step, stack: frames.map((f) => ({ ...f })) });
  };
  const byLine = new Map(doc.defs.map((d) => [d.line, d]));
  const defOf = (fn: PosFn) => byLine.get(fn.line);
  const getPosition = (name: string): Point => {
    if (frames.length >= MAX_DEPTH) throw new Error(STACK_ERROR);
    const ins = positions.get(name)!;
    const frame: ArnauFrame = { name, sub: 0 };
    frames.push(frame);
    push({ op: "get", name });
    if (ins.found) {
      const fn = ins.posF[0]!;
      // Only posAt functions are ever stored with found set.
      const point = (fn as Extract<PosFn, { kind: "at" }>).point;
      frame.fn = fn;
      push({ op: "cached", name, fn, point, def: defOf(fn) });
      frames.pop();
      return point;
    }
    if (ins.posF.length <= 0) {
      mecorros++;
      push({ op: "mecorro", name, point: [0, 0] });
      frames.pop();
      return [0, 0];
    }
    const auxF = ins.posF.shift()!;
    ins.posF.push(auxF);
    frame.fn = auxF;
    const def = defOf(auxF);
    push({ op: "shift", name, fn: auxF, def, length: ins.posF.length });
    let aux: Point;
    if (auxF.kind === "at") aux = auxF.point;
    else if (auxF.kind === "from") {
      frame.sub = 1;
      const pos = getPosition(auxF.base);
      frame.sub = 0;
      aux = [pos[0] + auxF.by[0], pos[1] + auxF.by[1]];
      push({ op: "value", name, fn: auxF, def, point: aux, placed: { name, point: aux, def: def!, from: [pos] } });
    } else {
      frame.sub = 1;
      const posA = getPosition(auxF.a);
      frame.sub = 2;
      const posB = getPosition(auxF.b);
      frame.sub = 0;
      aux = [(posA[0] + posB[0]) / 2, (posA[1] + posB[1]) / 2];
      push({ op: "value", name, fn: auxF, def, point: aux, placed: { name, point: aux, def: def!, from: [posB, posA] } });
    }
    ins.posF = [{ kind: "at", point: aux, stored: true, line: auxF.line }];
    ins.found = true;
    push({ op: "store", name, fn: auxF, def, point: aux });
    frames.pop();
    return aux;
  };
  try {
    if (!positions.has(GOAL)) return { kind: "arnau", steps, answer: null, mecorros, error: "TypeError: positions.get(\"SHOVEL\") is undefined" };
    return { kind: "arnau", steps, answer: getPosition(GOAL), mecorros };
  } catch (e) {
    return { kind: "arnau", steps, answer: null, mecorros, error: (e as Error).message };
  }
}

// --- the reference: bottom-up from the "at" lines ------------------------------------------

export type ReferenceOp =
  /** Reading a line: an "at" is learned (or was known), a rule waits on its names. */
  | "read"
  /** The walk reaches `newlyKnown[i]`. */
  | "wake"
  /** `apply(rule, known)`: a point, or undefined while one of its names is unknown. */
  | "apply";

export interface ReferenceStep {
  op: ReferenceOp;
  name: string;
  def?: Def;
  /** "wake" and "apply": the index in `newlyKnown`. */
  i: number;
  point?: Point;
  /** "read" of an "at" and "apply": whether `learn` added it (false: already known, or no point). */
  learned?: boolean;
  /** "wake": how many rules wait on the name. */
  rules?: number;
  /** "apply": the rule's names that aren't known yet. */
  unknown?: string[];
  /** `known.size` and `newlyKnown.length` after the step. */
  known: number;
  placed?: Placed;
}

export interface ReferenceModel {
  kind: "reference";
  steps: ReferenceStep[];
  answer: Point | null;
  /** The order names were learned. */
  newlyKnown: string[];
  error?: string;
}

export function reference(doc: Doc): ReferenceModel {
  const known = new Map<string, Point>();
  const waitingOn = new Map<string, Def[]>();
  const newlyKnown: string[] = [];
  const steps: ReferenceStep[] = [];
  const learn = (name: string, point: Point) => {
    if (known.has(name)) return false;
    known.set(name, point);
    newlyKnown.push(name);
    return true;
  };
  const wait = (rule: Def, on: string) => {
    const list = waitingOn.get(on);
    if (list) list.push(rule);
    else waitingOn.set(on, [rule]);
  };
  for (const d of doc.defs) {
    if (d.kind === "at") {
      const learned = learn(d.name, d.at!);
      steps.push({ op: "read", name: d.name, def: d, i: -1, point: d.at!, learned, known: known.size, placed: learned ? { name: d.name, point: d.at!, def: d, from: [] } : undefined });
    } else {
      for (const r of d.refs) wait(d, r);
      steps.push({ op: "read", name: d.name, def: d, i: -1, known: known.size });
    }
  }
  for (let i = 0; i < newlyKnown.length && !known.has(GOAL); i++) {
    const name = newlyKnown[i]!;
    const rules = waitingOn.get(name) ?? [];
    steps.push({ op: "wake", name, i, rules: rules.length, known: known.size });
    for (const rule of rules) {
      const ends = rule.refs.map((r) => known.get(r));
      const unknown = rule.refs.filter((r) => !known.has(r));
      let point: Point | undefined;
      if (unknown.length === 0) {
        point = rule.kind === "offset" ? [ends[0]![0] + rule.by![0], ends[0]![1] + rule.by![1]] : [(ends[0]![0] + ends[1]![0]) / 2, (ends[0]![1] + ends[1]![1]) / 2];
      }
      const learned = point ? learn(rule.name, point) : false;
      steps.push({
        op: "apply",
        name: rule.name,
        def: rule,
        i,
        point,
        learned,
        unknown,
        known: known.size,
        placed: learned ? { name: rule.name, point: point!, def: rule, from: ends as Point[] } : undefined,
      });
      if (steps.length >= MAX_STEPS) return { kind: "reference", steps, answer: null, newlyKnown, error: "too many steps to replay" };
    }
  }
  const answer = known.get(GOAL) ?? null;
  return { kind: "reference", steps, answer, newlyKnown, error: answer ? undefined : "Error: SHOVEL cannot be located" };
}

export type Day7Model = AleixModel | ArnauModel | ReferenceModel;

export function solve(text: string, variant: string): { doc: Doc; model: Day7Model } {
  const doc = parseDoc(text);
  const model = variant === "arnau" ? arnau(doc) : variant === "reference" ? reference(doc) : aleix(doc);
  return { doc, model };
}

/** What each file prints for its answer. */
export function printed(model: Day7Model): string {
  const p = model.answer;
  if (model.kind === "aleix") return p ? `SHOVEL [ ${p[0]}, ${p[1]} ]` : "SHOVEL null";
  return p ? `${p[0]},${p[1]}` : "";
}
