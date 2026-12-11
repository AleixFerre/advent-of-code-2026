import { describe, expect, test } from "bun:test";
import { randomInput } from "../../domain/input";
import generator from "./generator";
import { AMOUNT, COLORS, parseMoves, solve } from "./model";
import sample from "./sample.txt?raw";
import sampleEdge from "./sample-edge.txt?raw";
import { ALT_CODE, LOWEST_CODE, ORDER_CODE, SIM_CODE, WALK_CODES } from "./visualization";

/** Part 1's solution files by variant, as the solution repository names them. */
const PART1_FILES: Record<string, string> = {
  "": "day2-1-aleix.ts",
  arnau: "day2-1-arnau.ts",
  // Joel's is shown (and traced) as his original Java.
  joel: "day2-1-joel.java",
  reference: "day2-1-reference.ts",
};

const linesOf = async (file: string) =>
  (await Bun.file(new URL(`../../../../day-2/${file}`, import.meta.url)).text()).split("\n");

/** Every text must be in exactly one line of the file: the code panel highlights that one. */
async function expectOnce(file: string, texts: string[]) {
  const lines = await linesOf(file);
  for (const text of texts) {
    expect({ text, count: lines.filter((line) => line.includes(text)).length }).toEqual({ text, count: 1 });
  }
}

describe("day 2 code trace", () => {
  for (const [variant, file] of Object.entries(PART1_FILES)) {
    test(`every traced line is in ${file}`, async () => {
      const code = WALK_CODES[variant]!;
      const texts = [code.start, code.prepare, code.init, code.step, code.lap, code.added, code.print];
      await expectOnce(file, texts.filter((text): text is string => text !== undefined));
    });
  }

  test("every traced line is in day2-2-joel.java", async () => {
    await expectOnce("day2-2-joel.java", Object.values(SIM_CODE));
  });

  test("every traced line is in day2-2-aleix.ts", async () => {
    await expectOnce("day2-2-aleix.ts", Object.values(ORDER_CODE));
  });

  test("every traced line is in day2-2-arnau.ts", async () => {
    await expectOnce("day2-2-arnau.ts", Object.values(ALT_CODE));
  });

  test("every traced line is in day2-2-reference.ts", async () => {
    await expectOnce("day2-2-reference.ts", Object.values(LOWEST_CODE));
  });
});

/** `day-2/day2-2-joel.java`, line by line, on a string. */
function joel(text: string): number {
  const colors = [...COLORS] as string[];
  const charAtMaxDistanceAtRanking = (c: string, nextBestPos: number) =>
    colors[(colors.indexOf(c) - nextBestPos + AMOUNT + 1) % AMOUNT]!;
  let instructions = text.trim();
  let total = 0;
  let currentPosIdx = 0;
  while (instructions.length > 0) {
    for (let ranking = 1; ranking <= AMOUNT; ranking++) {
      const pos = instructions.indexOf(charAtMaxDistanceAtRanking(colors[currentPosIdx]!, ranking));
      if (pos !== -1) {
        const nextPos = colors.indexOf(instructions.charAt(pos));
        let distanceMoved = (nextPos - currentPosIdx + AMOUNT) % AMOUNT;
        if (distanceMoved === 0) distanceMoved = AMOUNT;
        total += distanceMoved;
        currentPosIdx = nextPos;
        instructions = instructions.slice(0, pos) + instructions.slice(pos + 1);
        break;
      }
    }
  }
  return total;
}

describe("day 2 part 2, Joel's simulation", () => {
  const inputs = [sample, sampleEdge, "r", "vvb", "rgv", ...["a", "k3x9q", "zzzzz"].map((seed) => randomInput(generator, seed).text)];

  test("answers like the Java and like the main solution", () => {
    for (const text of inputs) {
      const moves = parseMoves(text);
      const model = solve(moves, 2, "joel");
      expect(model.total).toBe(joel(text));
      if (moves.includes(0)) expect(model.total).toBe(solve(moves, 2).total);
    }
  });

  test("tries rankings in order and deletes what indexOf finds", () => {
    const text = sample.trim();
    let instructions = text;
    for (const step of solve(parseMoves(text), 2, "joel").sim!.steps) {
      expect(step.length).toBe(instructions.length);
      step.probes.forEach((probe, j) => {
        expect(probe.ranking).toBe(j + 1);
        expect(probe.pos).toBe(instructions.indexOf(COLORS[probe.color]!));
      });
      expect(step.probes.slice(0, -1).every((probe) => probe.pos === -1)).toBe(true);
      expect(text[step.index]).toBe(COLORS[step.color]);
      instructions = instructions.slice(0, step.pos) + instructions.slice(step.pos + 1);
    }
    expect(instructions).toBe("");
  });

  test("ranking 1 is the same colour, then 5, 4... sectors on", () => {
    // r×5, then r misses and v (ranking 2) hits.
    const steps = solve(parseMoves(sample), 2, "joel").sim!.steps;
    expect(steps[5]!.probes.map((p) => COLORS[p.color]).join("")).toBe("rv");
    expect(steps[5]!.distance).toBe(5);
    expect(steps[0]!.distance).toBe(AMOUNT);
  });
});

describe("day 2 part 2, the reference's lowest", () => {
  test("keeps the smallest colour after red, and answers like the others", () => {
    expect(solve(parseMoves(sample), 2, "reference").lowest!.lowest).toBe(1);
    expect(solve(parseMoves(sampleEdge), 2, "reference").lowest!.lowest).toBe(3);
    expect(solve(parseMoves("rrr"), 2, "reference").lowest!.lowest).toBe(AMOUNT);
    for (const text of [sample, sampleEdge, "r", "rrr", "rv", "rgg"]) {
      const moves = parseMoves(text);
      expect(solve(moves, 2, "reference").total).toBe(solve(moves, 2, "arnau").total);
    }
  });
});
