/**
 * Runs and times every TypeScript solution of a day, the way the reviews'
 * `timeMs` is measured: the median of many runs on the real input, after a
 * few warm-up runs, with each solution's own file reading included.
 *
 *   bun .claude/skills/add-day/scripts/bench.ts <day> [--part 1|2] [--only <author>] [--runs 20] [--warmup 3] [--budget 10] [--input <file>]
 *
 * `--budget <seconds>` caps each solution's timing: warm-up stops once it has
 * used a quarter of the budget, and the measured runs stop once they have used
 * the whole budget, after at least 5 of them. A slow solution is then timed on
 * fewer runs instead of holding everything up; the row says how many. 0 turns
 * the cap off.
 *
 * `--only reference` runs only the files of that author (`dayN-P-reference.ts`):
 * the blind reference writer times its own code without seeing anyone else's.
 *
 * Run it from the repo root. The solutions read `day-N/input.txt` relative to
 * the working directory, so the script runs them from a temporary directory
 * holding a copy of the input: `--input` swaps in any other file (the
 * puzzle's example, a generated input, a CRLF copy...) without touching the
 * real one. Their `console.log` is captured; the answer is the last number
 * of its last line, so "Total distance traveled: 3914" (a Java port printing
 * what the Java prints) compares equal to a bare "3914".
 *
 * Java originals (`.java` beside a `.ts` port) are not timed here: the port
 * runs instead and is flagged. Time the Java itself with `JavaBench.java`.
 */
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const args = process.argv.slice(2);
const flag = (name: string) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const day = Number(args[0]);
if (!Number.isInteger(day) || day < 1) {
  console.error("Usage: bun .claude/skills/add-day/scripts/bench.ts <day> [--part 1|2] [--only <author>] [--runs 20] [--warmup 3] [--budget 10] [--input <file>]");
  process.exit(1);
}
const onlyPart = flag("part");
const onlyAuthor = flag("only")?.toLowerCase();
const runs = Number(flag("runs") ?? 20);
const warmup = Number(flag("warmup") ?? 3);
const budgetMs = Number(flag("budget") ?? 10) * 1000;
/** Fewest measured runs a budget can cut a solution down to. */
const MIN_RUNS = 5;

const root = resolve(import.meta.dir, "../../../..");
const dayDir = join(root, `day-${day}`);
const input = resolve(flag("input") ?? join(dayDir, "input.txt"));
if (!existsSync(input)) {
  console.error(`No input at ${input}. The real input is personal and gitignored: ask the user to save it as day-${day}/input.txt.`);
  process.exit(1);
}

const pattern = new RegExp(`^day${day}-([12])-([a-z][\\w-]*)\\.ts$`, "i");
const files = readdirSync(dayDir)
  .map((name) => ({ name, match: pattern.exec(name) }))
  .filter((f): f is { name: string; match: RegExpExecArray } => f.match !== null)
  .filter((f) => !onlyPart || f.match[1] === onlyPart)
  .filter((f) => !onlyAuthor || f.match[2]!.toLowerCase() === onlyAuthor)
  .sort((a, b) => a.match[1]!.localeCompare(b.match[1]!) || a.name.localeCompare(b.name));

// The solutions open `day-N/input.txt`: give them a copy of the chosen input.
const sandbox = mkdtempSync(join(tmpdir(), "aoc-bench-"));
mkdirSync(join(sandbox, `day-${day}`));
copyFileSync(input, join(sandbox, `day-${day}`, "input.txt"));
const home = process.cwd();
process.chdir(sandbox);

interface Row {
  file: string;
  part: string;
  answer: string;
  /** The last number printed, what answers are compared on. */
  value: string;
  median?: number;
  min?: number;
  max?: number;
  /** Measured runs, fewer than asked when the budget ran out. */
  runs?: number;
  note: string;
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2]! : (s[s.length / 2 - 1]! + s[s.length / 2]!) / 2;
};

const rows: Row[] = [];
try {
  for (const { name, match } of files) {
    const part = match[1]!;
    const javaTwin = existsSync(join(dayDir, name.replace(/\.ts$/, ".java")));
    const note = javaTwin ? "faithful TS port of a .java (the review times the Java: JavaBench)" : "";
    const mod = await import(join(dayDir, name));
    const fns = Object.entries(mod).filter(([key, value]) => typeof value === "function" && key.startsWith("day"));
    if (fns.length !== 1) {
      rows.push({ file: name, part, answer: "?", value: "?", note: `expected one exported dayN… function, found ${fns.length}` });
      continue;
    }
    const run = fns[0]![1] as () => unknown;

    const log = console.log;
    let out: string[] = [];
    console.log = (...parts: unknown[]) => void out.push(parts.map(String).join(" "));
    const times: number[] = [];
    let error = "";
    try {
      const warmStart = performance.now();
      for (let i = 0; i < warmup; i++) {
        await run();
        if (budgetMs && performance.now() - warmStart > budgetMs / 4) break;
      }
      let spent = 0;
      for (let i = 0; i < runs; i++) {
        out = [];
        const start = performance.now();
        await run();
        times.push(performance.now() - start);
        spent += times.at(-1)!;
        if (budgetMs && spent >= budgetMs && times.length >= Math.min(MIN_RUNS, runs)) break;
      }
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
    } finally {
      console.log = log;
    }
    const answer = error ? `threw: ${error}` : (out.at(-1) ?? "(nothing printed)");
    rows.push({
      file: name,
      part,
      answer,
      value: error ? answer : (/-?\d+(?:\.\d+)?(?!.*\d)/.exec(answer)?.[0] ?? answer),
      ...(times.length ? { median: median(times), min: Math.min(...times), max: Math.max(...times), runs: times.length } : {}),
      note,
    });
  }
} finally {
  process.chdir(home);
  rmSync(sandbox, { recursive: true, force: true });
}

const ms = (n?: number) => (n === undefined ? "-" : n >= 100 ? n.toFixed(0) : n >= 10 ? n.toFixed(1) : n.toFixed(2));
console.log(`Day ${day} on ${input} · median of ${runs} runs after ${warmup} warm-up${budgetMs ? `, at most ${budgetMs / 1000} s per solution` : ""}\n`);
for (const part of ["1", "2"]) {
  const inPart = rows.filter((r) => r.part === part);
  if (!inPart.length) continue;
  const reference = inPart.find((r) => /-reference\.ts$/.test(r.file));
  console.log(`Part ${part}`);
  for (const r of inPart) {
    const differs = reference && r !== reference && r.value !== reference.value ? "  ≠ reference" : "";
    const ratio = reference?.median && r.median && r !== reference ? `  ${(r.median / reference.median).toFixed(1)}× ref` : "";
    console.log(
      `  ${r.file.padEnd(24)} ${r.value.padEnd(18)} median ${ms(r.median).padStart(7)} ms  (min ${ms(r.min)}, max ${ms(r.max)}${r.runs !== undefined && r.runs < runs ? `, ${r.runs} runs: budget` : ""})${ratio}${differs}${r.note ? `  · ${r.note}` : ""}`,
    );
  }
  console.log();
}
