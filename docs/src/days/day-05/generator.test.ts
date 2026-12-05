import { describe, expect, test } from "bun:test";
import { randomInput } from "../../domain/input";
import type { Seed } from "../../domain/random";
import generator, { SHAPE } from "./generator";
import { javaHashSetOrder, LIMIT, outcomeOf, solve, type Day5Model, type Outcome } from "./model";
import sample from "./sample.txt?raw";

const generate = (seed: Seed) => randomInput(generator, seed).text;

const SEEDS = ["a", "k3x9q", "zzzzz", "00000", "hello", "b7", "q1w2e"];

// --- the solution files' buttons and searches, minus the file reading, instrumented --------------
// `log` gets every value pressed (a visit), in the order the loops press them, with its level.

type Fn = (x: number) => number;
type Log = [value: number, level: number][];

/** `day5-P-aleix.ts`'s parseButtons. */
function aleixButtons(input: string): Fn[] {
  return input.split(" ").map((token) => {
    const label = token.slice(1, -1);
    if (/^\d$/.test(label)) {
      const digit = Number(label);
      return (value) => value * 10 + digit;
    }
    if (label.startsWith("*")) {
      const factor = Number(label.slice(1));
      return (value) => value * factor;
    }
    if (label.startsWith("/")) {
      const divisor = Number(label.slice(1));
      return (value) => Math.floor(value / divisor);
    }
    if (label.includes("->")) {
      const [from, to] = label.split("->") as [string, string];
      return (value) => Number(String(value).replaceAll(from, to));
    }
    if (label === "oct") return (value) => Number(value.toString(8));
    if (label === "bksp") return (value) => Math.floor(value / 10);
    throw new Error(`Unsupported button: ${label}`);
  });
}

/** `day5-1-aleix.ts`. */
function aleix1(input: string, log: Log): number {
  const buttons = aleixButtons(input);
  let values = new Set([0]);
  for (let press = 0; press < 3; press++) {
    values = new Set(
      [...values].flatMap((value) => {
        log.push([value, press]);
        return buttons.map((button) => button(value));
      }),
    );
  }
  return [...values].reduce((acc, curr) => acc + curr, 0);
}

/** `day5-2-aleix.ts`. */
function aleix2(input: string, log: Log, outcomes: Outcome[]): number {
  const buttons = aleixButtons(input);
  const reachable = new Set([0]);
  const queue = [0];
  for (const value of queue) {
    log.push([value, 0]);
    for (const button of buttons) {
      const next = button(value);
      if (next < LIMIT && !reachable.has(next)) {
        reachable.add(next);
        queue.push(next);
        outcomes.push("new");
      } else outcomes.push(next < LIMIT ? "seen" : "over");
    }
  }
  return [...reachable].reduce((acc, curr) => acc + curr, 0);
}

/** `day5-P-arnau.ts`'s makeFunction. */
function arnauButtons(input: string): Fn[] {
  return input.split(" ").map((button) => {
    if (/\[\d\]/.test(button)) return ((n: number) => (x: number) => x * 10 + n)(Number(button.match(/\d/g)));
    if (/\[\*\d\]/.test(button)) return ((n: number) => (x: number) => x * n)(Number(button.match(/\d/g)));
    if (/\[\/\d\]/.test(button)) return ((n: number) => (x: number) => Math.trunc(x / n))(Number(button.match(/\d/g)));
    if (/\[\d->\d\]/.test(button)) {
      const [n, m] = button.match(/\d/g)!.map(Number) as [number, number];
      return (x: number) => Number(x.toString().replaceAll(n.toString(), m.toString()));
    }
    if (/\[oct\]/.test(button)) return (x: number) => Number(x.toString(8));
    if (/\[bksp\]/.test(button)) return (x: number) => Math.trunc(x / 10);
    throw new Error("BUTTON NOT FOUND");
  });
}

/** `day5-1-arnau.ts`. */
function arnau1(input: string, log: Log): number {
  const buttonArr = arnauButtons(input);
  const solutions = new Map<number, boolean>();
  solutions.set(0, false);
  for (let i = 0; i < 3; i++) {
    [...solutions].filter((a) => !a[1]).forEach((solution) => {
      log.push([solution[0], i]);
      buttonArr.forEach((buttonFunction) => {
        const result = buttonFunction(solution[0]);
        if (!solutions.has(result)) solutions.set(result, false);
      });
      solutions.set(solution[0], true);
    });
  }
  return [...solutions].reduce((val, solution) => solution[0] + val, 0);
}

/** `day5-2-arnau.ts`. */
function arnau2(input: string, log: Log, outcomes: Outcome[]): number {
  const buttonArr = arnauButtons(input);
  const solutions = new Set<number>([0]);
  const exploredSolutions = new Set<number>();
  solutions.forEach((solution) => {
    log.push([solution, 0]);
    buttonArr.forEach((buttonFunction) => {
      const result = buttonFunction(solution);
      if (!exploredSolutions.has(result) && result < 10000) {
        outcomes.push(solutions.has(result) ? "waiting" : "new");
        solutions.add(result);
      } else outcomes.push(exploredSolutions.has(result) ? "explored" : "over");
    });
    exploredSolutions.add(solution);
    solutions.delete(solution);
  });
  return [...exploredSolutions].reduce((val, solution) => solution + val, 0);
}

/** `day5-P-joel.java`'s parseButtons (the TS port's). */
function joelButtons(input: string): Fn[] {
  const buttons: Fn[] = [];
  for (const [, cmd] of input.matchAll(/\[(.*?)\]/g)) {
    const c = cmd!;
    if (c.startsWith("*")) buttons.push((current) => current * Number(c.substring(1)));
    else if (c.startsWith("/")) buttons.push((current) => Math.trunc(current / Number(c.substring(1))));
    else if (c.includes("->")) {
      const [target, replacement] = c.split("->") as [string, string];
      buttons.push((current) => Number(String(current).replaceAll(target, replacement)));
    } else if (c === "oct") buttons.push((current) => Number(current.toString(8)));
    else if (c === "bksp") buttons.push((current) => (current < 10 ? 0 : Math.trunc(current / 10)));
    else buttons.push((current) => (current === 0 ? Number(c) : Number(String(current) + c)));
  }
  return buttons;
}

/**
 * `day5-1-joel.java`'s calculateReachableSum, with JS Sets: the same levels and
 * sum, but each level walked in insertion order instead of Java's hash order
 * (checked separately against the JDK below).
 */
function joel1(input: string, log: Log): number {
  const buttons = joelButtons(input);
  const allReachedNumbers = new Set([0]);
  let currentLevel = new Set([0]);
  for (let depth = 1; depth <= 3; depth++) {
    const nextLevel = new Set<number>();
    for (const currentVal of currentLevel) {
      log.push([currentVal, depth - 1]);
      for (const button of buttons) {
        const result = button(currentVal);
        nextLevel.add(result);
        allReachedNumbers.add(result);
      }
    }
    currentLevel = nextLevel;
  }
  return [...allReachedNumbers].reduce((a, b) => a + b, 0);
}

/** `day5-2-joel.java`'s calculateAllReachableSum. */
function joel2(input: string, log: Log, outcomes: Outcome[]): number {
  const buttons = joelButtons(input);
  const visited = new Set([0]);
  const queue = [0];
  while (queue.length > 0) {
    const current = queue.shift()!;
    log.push([current, 0]);
    for (const button of buttons) {
      const nextVal = button(current);
      if (nextVal <= 9999) {
        if (!visited.has(nextVal)) {
          visited.add(nextVal);
          queue.push(nextVal);
          outcomes.push("new");
        } else outcomes.push("seen");
      } else outcomes.push("over");
    }
  }
  return [...visited].reduce((a, b) => a + b, 0);
}

/** `day5-1-reference.ts`'s sumReachable (its buttons agree with Aleix's on one-digit operands). */
function reference1(input: string, log: Log): number {
  const buttons = aleixButtons(input);
  const seen = new Set([0]);
  let sum = 0;
  let frontier = [0];
  for (let press = 0; press < 3 && frontier.length > 0; press++) {
    const next: number[] = [];
    for (const value of frontier) {
      log.push([value, press]);
      for (const button of buttons) {
        const result = button(value);
        if (seen.has(result)) continue;
        seen.add(result);
        sum += result;
        next.push(result);
      }
    }
    frontier = next;
  }
  return sum;
}

/** `day5-2-reference.ts`'s sumReachable. */
function reference2(input: string, log: Log, outcomes: Outcome[]): number {
  const buttons = aleixButtons(input);
  const seen = new Uint8Array(LIMIT);
  const queue = new Uint16Array(LIMIT);
  let tail = 0;
  let sum = 0;
  seen[0] = 1;
  queue[tail++] = 0;
  for (let head = 0; head < tail; head++) {
    const value = queue[head]!;
    log.push([value, 0]);
    for (const button of buttons) {
      const next = button(value);
      if (next >= LIMIT || seen[next]) {
        outcomes.push(next >= LIMIT ? "over" : "seen");
        continue;
      }
      seen[next] = 1;
      sum += next;
      queue[tail++] = next;
      outcomes.push("new");
    }
  }
  return sum;
}

const PART1: Record<string, (input: string, log: Log) => number> = { "": aleix1, arnau: arnau1, joel: joel1, reference: reference1 };
const PART2: Record<string, (input: string, log: Log, outcomes: Outcome[]) => number> = { "": aleix2, arnau: arnau2, joel: joel2, reference: reference2 };

const visitsOf = (model: Day5Model): Log => model.visits.map((v) => [v.value, v.level]);
const outcomesOf = (model: Day5Model) => Array.from(model.outcomes, (_, i) => outcomeOf(model, i));
/** Visits grouped by level, each level sorted: Joel's levels hold the same values in another order. */
const levelSets = (log: Log) => [0, 1, 2].map((l) => log.filter(([, level]) => level === l).map(([v]) => v).sort((a, b) => a - b));

describe("day 5 generator", () => {
  test("is deterministic", () => {
    expect(generate("abc")).toBe(generate("abc"));
  });

  for (const seed of SEEDS) {
    test(`seed ${seed} is shaped like the real input`, () => {
      const text = generate(seed);
      expect(text).toMatch(/^\[[^\]]+\]( \[[^\]]+\])*$/);
      const labels = text.split(" ").map((t) => t.slice(1, -1));
      expect(new Set(labels).size).toBe(labels.length);
      const count = (re: RegExp) => labels.filter((l) => re.test(l)).length;
      const within = (n: number, range: { min: number; max: number }) => n >= range.min && n <= range.max;
      expect(within(count(/^[1-9]$/), SHAPE.appends)).toBe(true);
      expect(within(count(/^\*[2-9]$/), SHAPE.multiplies)).toBe(true);
      expect(within(count(/^\/[2-9]$/), SHAPE.divides)).toBe(true);
      expect(within(count(/^\d->\d$/), SHAPE.replacements)).toBe(true);
      expect(labels.filter((l) => /^(\d)->\1$/.test(l))).toEqual([]);
      expect(count(/^oct$/)).toBe(1);
      expect(count(/^bksp$/)).toBe(1);
      expect(labels.length).toBe(count(/^[1-9]$/) + count(/^\*[2-9]$/) + count(/^\/[2-9]$/) + count(/^\d->\d$/) + 2);
    });
  }
});

describe("day 5 models replay their files", () => {
  const inputs = [sample, ...SEEDS.map(generate)];

  test("the sample's answers", () => {
    for (const variant of Object.keys(PART1)) {
      expect(solve(sample, 1, variant).total).toBe(4268);
      expect(solve(sample, 2, variant).total).toBe(35332647);
    }
  });

  for (const [variant, port] of Object.entries(PART1)) {
    test(`part 1 ${variant || "aleix"}: same visits, levels and sum as the file`, () => {
      for (const input of inputs) {
        const log: Log = [];
        const total = port(input, log);
        const model = solve(input, 1, variant);
        expect(model.total).toBe(total);
        if (variant === "joel") expect(levelSets(visitsOf(model))).toEqual(levelSets(log));
        else expect(visitsOf(model)).toEqual(log);
      }
    });
  }

  for (const [variant, port] of Object.entries(PART2)) {
    test(`part 2 ${variant || "aleix"}: same visits, outcomes and sum as the file`, () => {
      for (const input of inputs) {
        const log: Log = [];
        const outcomes: Outcome[] = [];
        const total = port(input, log, outcomes);
        const model = solve(input, 2, variant);
        expect(model.total).toBe(total);
        expect(visitsOf(model)).toEqual(log);
        expect(outcomesOf(model)).toEqual(outcomes);
      }
    });
  }

  test("every file agrees with the reference", () => {
    for (const input of inputs) {
      for (const part of [1, 2] as const) {
        const totals = Object.keys(PART1).map((variant) => solve(input, part, variant).total);
        expect(new Set(totals).size).toBe(1);
      }
    }
  });

  test("Aleix's part 1 presses each level's values again, Arnau's and the reference's press each value once", () => {
    const pressedTwice = (model: Day5Model) => model.visits.length - new Set(model.visits.map((v) => v.value)).size;
    expect(pressedTwice(solve(sample, 1, ""))).toBeGreaterThan(0);
    expect(pressedTwice(solve(sample, 1, "joel"))).toBeGreaterThan(0);
    expect(pressedTwice(solve(sample, 1, "arnau"))).toBe(0);
    expect(pressedTwice(solve(sample, 1, "reference"))).toBe(0);
  });
});

describe("Java's HashSet order (Joel's part 1 levels)", () => {
  // Printed by a real JDK 21 running day5-1-joel.java's loop: each depth's currentLevel, in iteration order.
  const JDK: Record<string, string[]> = {
    "[9] [*9] [/2] [1->9] [oct] [bksp]": ["0", "0 9", "0 81 99 4 9 11"],
    "[6->2] [3->7] [bksp] [4] [3] [8->9] [/7] [*7] [oct] [*9]": ["0", "0 3 4", "0 33 34 3 4 36 21 7 27 43 44 28"],
  };

  for (const [input, levels] of Object.entries(JDK)) {
    test(`matches the JDK on ${input}`, () => {
      const model = solve(input, 1, "joel");
      expect(model.approximate).toBe(false);
      expect([0, 1, 2].map((l) => model.visits.filter((v) => v.level === l).map((v) => v.value).join(" "))).toEqual(levels);
    });
  }

  test("orders by bin, then by insertion, and resizes past 0.75 × capacity", () => {
    // 12 values fit 16 bins: 17 and 1 share bin 1, in insertion order.
    const twelve = [17, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
    expect(javaHashSetOrder(twelve).keys).toEqual([17, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    // A 13th grows the table to 32 bins: 17 moves to bin 17, after the others.
    expect(javaHashSetOrder([...twelve, 12]).keys).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 17]);
  });

  test("no level of a generated input needs a tree bin", () => {
    for (const seed of SEEDS) expect(solve(generate(seed), 1, "joel").approximate).toBe(false);
  });
});
