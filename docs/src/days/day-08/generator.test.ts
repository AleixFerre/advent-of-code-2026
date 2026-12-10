import { describe, expect, test } from "bun:test";
import { randomInput } from "../../domain/input";
import type { Seed } from "../../domain/random";
import generator, { SHAPE } from "./generator";
import { blockOf, buildAleix, buildJoel, chainAleix, chainArnau, chainReference, hopFrom, hopTo, linearSearchK, solve, type ArnauHop, type ReferenceHop } from "./model";
import sample from "./sample.txt?raw";

const generate = (seed: Seed) => randomInput(generator, seed).text;
const SEEDS = ["a", "k3x9q", "zzzzz", "00000", "hello", "q1w2e"];

// --- the solution files, minus the file reading, instrumented -----------------------------------

/** `day8-1-aleix.ts`; `log` gets each step's `i`. */
function aleix1(text: string, log: number[]): string {
  const lines = text.split("\n").map((l) => l.split(": ")[1]!);
  const seed = lines[0]!;
  const start = Number(lines[1]);
  const length = Number(lines[2]);
  let final = seed;
  const finalLength = start + length;
  let i = 1;
  while (final.length < finalLength) {
    log.push(i);
    const appended = final
      .slice(i - 1, i + i - 1)
      .split("")
      .toReversed()
      .join("");
    final += appended;
    i++;
  }
  return final.slice(start - 1, start + length - 1);
}

/** `day8-1-joel.java`'s `findPasswordFromSeed`, with a `StringBuilder` as a char array; `log` gets each step and its branch. */
function joel1(text: string, log: [number, boolean][]): string {
  let seed: string | null = null;
  let passwordStart: number | null = null;
  let passwordLength: number | null = null;
  for (const line of text.split("\n")) {
    if (line.trim() === "") continue;
    const at = line.indexOf(":");
    const parts = at < 0 ? [line] : [line.slice(0, at), line.slice(at + 1)];
    if (parts.length < 2) continue;
    const key = parts[0]!.trim();
    const value = parts[1]!.trim();
    switch (key) {
      case "Seed":
        seed = value;
        break;
      case "Password start":
        passwordStart = Number.parseInt(value, 10);
        break;
      case "Password length":
        passwordLength = Number.parseInt(value, 10);
        break;
    }
  }
  const sb: string[] = seed!.split("");
  const requiredLength = passwordStart! + passwordLength! - 1;
  let step = 1;
  while (sb.length < requiredLength) {
    const startIndex = step - 1;
    const endIndex = startIndex + step;
    if (endIndex <= sb.length) {
      log.push([step, false]);
      const segment = sb.slice(startIndex, endIndex).join("");
      for (const c of segment.split("").reverse()) sb.push(c);
    } else {
      log.push([step, true]);
      const segment = sb.slice(startIndex).join("");
      for (const c of segment.split("").reverse()) sb.push(c);
    }
    step++;
  }
  return sb.slice(passwordStart! - 1, passwordStart! - 1 + passwordLength!).join("");
}

/** `day8-1-arnau.ts` / `day8-2-arnau.ts`; `log` gets every `n` `findOriginalLeter` is called with. */
function arnau(text: string, part: 1 | 2, log: number[]): string {
  const file = String(text).trim();
  const input = file.split("\n");
  const sequence = input[0]!.split(" ")[1]!;
  const start = Number(input[1]!.split(" ")[2]) + (part === 2 ? 100000000000000 : 0);
  const length = Number(input[2]!.split(" ")[2]);
  let solution = "";
  const inverseTriangularNumber = (n: number) => {
    return (Math.sqrt(n * 8 + 1) - 1) / 2;
  };
  const findOriginalLeter = (n: number, originalSequenceLength: number): number => {
    log.push(n);
    if (n <= originalSequenceLength) return n - 1;
    const aproxLeterPos = inverseTriangularNumber(n - originalSequenceLength - 1);
    const truncAprox = Math.trunc(aproxLeterPos);
    const reminder = Math.trunc((aproxLeterPos - truncAprox) * (aproxLeterPos + 1)) - 1;
    const leterPos = truncAprox * 2 - reminder;
    return findOriginalLeter(leterPos, originalSequenceLength);
  };
  for (let i = start; i < length + start; i++) {
    solution += sequence[findOriginalLeter(i, sequence.length)];
  }
  return solution;
}

/** `day8-1-reference.ts` / `day8-2-reference.ts`; `log` gets every position `letterAt` holds. */
function reference(input: string, part: 1 | 2, log: number[]): string {
  const triangle = (n: number) => (n * (n + 1)) / 2;
  const stepThatWrote = (appended: number) => {
    let previous = Math.floor((Math.sqrt(8 * appended + 1) - 1) / 2);
    while (triangle(previous) > appended) previous--;
    while (triangle(previous + 1) <= appended) previous++;
    return previous + 1;
  };
  const sourceOf = (appended: number) => {
    const step = stepThatWrote(appended);
    const offsetInBlock = appended - triangle(step - 1);
    return 2 * step - 2 - offsetInBlock;
  };
  const letterAt = (seed: string, position: number) => {
    log.push(position);
    while (position >= seed.length) {
      position = sourceOf(position - seed.length);
      log.push(position);
    }
    return seed.charAt(position);
  };
  const match = /Seed: (\w+)\s+Password start: (\d+)\s+Password length: (\d+)/.exec(input)!;
  const [, seed, start, length] = match as unknown as [string, string, string, string];
  const firstPosition = Number(start) + (part === 2 ? 100_000_000_000_000 : 0) - 1;
  return Array.from({ length: Number(length) }, (_, i) => letterAt(seed, firstPosition + i)).join("");
}

/** `day8-2-aleix.ts`, loops and all; `log` gets every `p` and the `k++` count of each search. */
function aleix2(text: string, log: { p: number; increments: number }[]): string {
  const lines = text.split("\n").map((l) => l.split(": ")[1]!);
  const seed = lines[0]!;
  const start = Number(lines[1]) + 100000000000000;
  const length = Number(lines[2]);
  const n = seed.length;
  const fin = (k: number, n: number) => n + (k * (k + 1)) / 2;
  const letraEn = (p: number, n: number, seed: string) => {
    while (p > n) {
      let k = 1;
      let increments = 0;
      while (fin(k, n) < p) {
        k++;
        increments++;
      }
      log.push({ p, increments });
      const j = p - fin(k - 1, n);
      const q = 2 * k - j;
      p = q;
    }
    return seed[p - 1];
  };
  let password = "";
  for (let p = start; p < start + length; p++) password += letraEn(p, n, seed);
  return password;
}

// --- the generator's shape -------------------------------------------------------------------------

describe("day 8 generator", () => {
  for (const seed of SEEDS) {
    test(`seed ${seed} is shaped like the real input`, () => {
      const text = generate(seed);
      expect(text.endsWith("\n")).toBe(false);
      const lines = text.split("\n");
      expect(lines.length).toBe(3);
      const m = /^Seed: ([a-z]+)\nPassword start: (\d+)\nPassword length: (\d+)$/.exec(text);
      expect(m).not.toBeNull();
      const [, s, start, length] = m!;
      expect(s!.length).toBeGreaterThanOrEqual(SHAPE.seed.min);
      expect(s!.length).toBeLessThanOrEqual(SHAPE.seed.max);
      expect(new Set(s).size).toBe(s!.length);
      expect(Number(start)).toBeGreaterThanOrEqual(SHAPE.start.min);
      expect(Number(start)).toBeLessThanOrEqual(SHAPE.start.max);
      expect(Number(length)).toBeGreaterThanOrEqual(SHAPE.length.min);
      expect(Number(length)).toBeLessThanOrEqual(SHAPE.length.max);
    });
  }
  test("the same seed gives the same input", () => {
    expect(generate("k3x9q")).toBe(generate("k3x9q"));
  });
});

// --- each model against its file ----------------------------------------------------------------------

const inputs: [string, string][] = [["sample", sample], ...SEEDS.map((s) => [`seed ${s}`, generate(s)] as [string, string])];

describe("day 8 part 1 models follow their files", () => {
  test("the sample's answers", () => {
    expect(buildAleix(sample).answer).toBe("dceacbed");
    expect(buildJoel(sample).printed).toBe("Extracted Password: dceacbed");
    expect(chainArnau(sample, 1).answer).toBe("dceacbed");
    expect(chainReference(sample, 1).answer).toBe("dceacbed");
  });

  for (const [name, text] of inputs) {
    test(`on ${name}`, () => {
      const log: number[] = [];
      const a = buildAleix(text);
      expect(a.answer).toBe(aleix1(text, log));
      expect(a.steps.map((s) => s.i)).toEqual(log);
      expect(a.final.length).toBeGreaterThanOrEqual(a.target);

      const jlog: [number, boolean][] = [];
      const j = buildJoel(text);
      expect(j.answer).toBe(joel1(text, jlog));
      expect(j.steps.map((s) => [s.i, s.fallback])).toEqual(jlog);
      // The fallback branch never runs.
      expect(j.steps.some((s) => s.fallback)).toBe(false);
      // Both build the same string, Joel's needs one letter less.
      expect(a.final.startsWith(j.final)).toBe(true);
      expect(j.target).toBe(a.target - 1);

      const nlog: number[] = [];
      const r = chainArnau(text, 1);
      expect(r.answer).toBe(arnau(text, 1, nlog));
      expect(r.chains.flatMap((c) => [c.from, ...c.hops.map((h) => (h as ArnauHop).leterPos)])).toEqual(nlog);
      expect(r.answer).toBe(a.answer);

      const plog: number[] = [];
      const f = chainReference(text, 1);
      expect(f.answer).toBe(reference(text, 1, plog));
      expect(f.chains.flatMap((c) => [c.from, ...c.hops.map((h) => (h as ReferenceHop).source)])).toEqual(plog);
      expect(f.answer).toBe(a.answer);
      // Every hop lands on the letter it copies.
      for (const c of f.chains) {
        expect(a.final[c.from]).toBe(c.letter);
        for (const h of c.hops) expect(a.final[hopFrom(h)]).toBe(a.final[hopTo(h)]);
      }
    });
  }
});

describe("day 8 part 2 models follow their files", () => {
  test("the sample's answers", () => {
    expect(chainAleix(sample).answer).toBe("edebcaac");
    expect(chainReference(sample, 2).answer).toBe("edebcaac");
    expect(chainArnau(sample, 2).answer).toBe("edebcaac");
  });

  for (const [name, text] of inputs.slice(0, 3)) {
    test(`on ${name}`, () => {
      const log: { p: number; increments: number }[] = [];
      const a = chainAleix(text);
      expect(a.answer).toBe(aleix2(text, log));
      expect(a.chains.flatMap((c) => c.hops.map((h) => ({ p: hopFrom(h), increments: (h as { k: number }).k - 1 })))).toEqual(log);

      const nlog: number[] = [];
      const r = chainArnau(text, 2);
      expect(r.answer).toBe(arnau(text, 2, nlog));
      expect(r.chains.flatMap((c) => [c.from, ...c.hops.map((h) => (h as ArnauHop).leterPos)])).toEqual(nlog);

      const plog: number[] = [];
      const f = chainReference(text, 2);
      expect(f.answer).toBe(reference(text, 2, plog));
      expect(f.chains.flatMap((c) => [c.from, ...c.hops.map((h) => (h as ReferenceHop).source)])).toEqual(plog);
      // Aleix's and the reference's jumps are the same, one 1-based and one 0-based.
      expect(a.answer).toBe(f.answer);
      expect(a.chains.map((c) => c.hops.map(hopTo))).toEqual(f.chains.map((c) => c.hops.map((h) => hopTo(h) + 1)));
    });
  }

  for (const [name, text] of inputs.slice(3)) {
    test(`on ${name} (without the slow linear search)`, () => {
      const nlog: number[] = [];
      expect(chainArnau(text, 2).answer).toBe(arnau(text, 2, nlog));
      const plog: number[] = [];
      expect(chainReference(text, 2).answer).toBe(reference(text, 2, plog));
      expect(chainAleix(text).answer).toBe(chainReference(text, 2).answer);
    });
  }

  test("linearSearchK stops where the loop does", () => {
    for (const n of [5, 8]) {
      for (let p = n + 1; p < 3000; p++) {
        let k = 1;
        while (n + (k * (k + 1)) / 2 < p) k++;
        expect(linearSearchK(p, n)).toBe(k);
      }
    }
  });

  test("blockOf finds the step that wrote each letter", () => {
    const a = buildAleix(sample);
    let p = a.puzzle.seed.length;
    for (const s of a.steps) {
      for (let c = 0; c < s.i; c++) expect(blockOf(++p, a.puzzle.seed.length)).toEqual({ block: s.i, col: c });
    }
  });

  test("solve picks each file's model", () => {
    expect(solve(sample, 1, "").kind).toBe("build");
    expect((solve(sample, 1, "joel") as { file: string }).file).toBe("joel");
    expect((solve(sample, 2, "") as { file: string }).file).toBe("aleix");
    expect((solve(sample, 2, "arnau") as { shift: number }).shift).toBe(1e14);
  });
});
