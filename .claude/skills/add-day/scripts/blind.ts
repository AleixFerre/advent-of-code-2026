/**
 * Prepares a day for the blind review: every solution of the day, the
 * reference included, copied under a letter with every trace of its author
 * removed, plus the inputs, each solution's answers and its measured times.
 * The reviewer agent only ever sees `<out>/blind/`; the letter → author key
 * goes to `<out>/key.json`, outside it.
 *
 *   bun .claude/skills/add-day/scripts/blind.ts <day> --out <scratchpad dir> [--seeds 5] [--statement <file>] [--extra-inputs <dir>]
 *
 * `--extra-inputs` adds every `.txt` in that folder to the inputs (the scaled-up
 * inputs the solutions were timed on, a day without a generator's own cases).
 * One named `…-1.txt` or `…-2.txt` is run only for that part.
 *
 * Run it from the repo root, after the benchmarks: it reads the part's
 * `problem`, `scaledInput`, `timeMs` and `scaledMs` from
 * `docs/src/days/day-XX/review.ts` when that file exists.
 *
 * What it strips: the credits line (`// Credits to …`, `// Reference
 * solution`), the exported function's name (renamed `solve`, since
 * `dayN_alt2` or `dayN_reference` gives the author away), and any team
 * name or GitHub login anywhere in the file (e.g. a hard-coded home path),
 * replaced by `user`. Nothing else changes. Letters are shuffled per day and
 * kept across the day's two parts, so "same as part 1" still means the same
 * author. A Java solution is shown as `X.java`, the file to judge, with its
 * faithful TypeScript port `X.port.ts` beside it, only for running.
 */
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { REFERENCE, TEAM } from "../../../../docs/src/domain/author";
import { createRng } from "../../../../docs/src/domain/random";
import { fastestTimes, isFastest, type DayReview } from "../../../../docs/src/domain/review";

const args = process.argv.slice(2);
const flag = (name: string) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const day = Number(args[0]);
const outFlag = flag("out");
if (!Number.isInteger(day) || day < 1 || !outFlag) {
  console.error("Usage: bun .claude/skills/add-day/scripts/blind.ts <day> --out <dir> [--seeds 5] [--statement <file>]");
  process.exit(1);
}
const seeds = Number(flag("seeds") ?? 5);
const root = resolve(import.meta.dir, "../../../..");
const dayDir = join(root, `day-${day}`);
const siteDir = join(root, "docs/src/days", `day-${String(day).padStart(2, "0")}`);
const out = resolve(outFlag);
const blind = join(out, "blind");
rmSync(blind, { recursive: true, force: true });
mkdirSync(join(blind, "inputs"), { recursive: true });

// --- the solutions, by author ------------------------------------------------
const pattern = new RegExp(`^day${day}-([12])-([a-z][\\w-]*)\\.(ts|java)$`, "i");
const files = readdirSync(dayDir)
  .map((name) => ({ name, match: pattern.exec(name) }))
  .filter((f): f is { name: string; match: RegExpExecArray } => f.match !== null);
const authorKeys = [...new Set(files.map((f) => f.match[2]!.toLowerCase()))];

// Shuffled with Math.random on purpose: nobody, the reviewer included, can guess a letter.
const shuffled = authorKeys
  .map((key) => ({ key, sort: Math.random() }))
  .sort((a, b) => a.sort - b.sort)
  .map(({ key }) => key);
const letterOf = new Map(shuffled.map((key, i) => [key, String.fromCharCode(65 + i)]));
const nameOf = (key: string) =>
  key === REFERENCE.name.toLowerCase() ? REFERENCE.name : (TEAM.find((m) => m.name.toLowerCase() === key)?.name ?? key);

const names = TEAM.flatMap((m) => [m.name, m.login ?? ""]).filter(Boolean);
const nameRegex = new RegExp(`\\b(${names.join("|")})\\b`, "gi");
const ENTRY_DECLARATION = /export\s+async\s+function\s+(\w+)\s*\(/;

/**
 * The name the entry function gets: `solve`, unless the file already uses that name for
 * something else (e.g. its own exported `solve(manual)` helper), then the next free one.
 */
function entryNameFor(source: string): string {
  const rest = source.replace(ENTRY_DECLARATION, "");
  return ["solve", "main", "run", "answer", "entry"].find((name) => !new RegExp(`\\b${name}\\b`).test(rest))!;
}

function scrub(source: string, ts: boolean): string {
  let text = source
    .split(/\r?\n/)
    .filter((line) => !/^\s*\/\/\s*(credits to|reference solution)\b/i.test(line))
    .join("\n")
    .replace(nameRegex, "user");
  if (ts) text = text.replace(ENTRY_DECLARATION, `export async function ${entryNameFor(text)}(`);
  return text;
}

interface Entry {
  part: string;
  letter: string;
  /** The file the reviewer judges. */
  shown: string;
  /** The TypeScript file that runs it. */
  runnable: string;
  language: "ts" | "java";
  /** The exported function that runs it. */
  entry: string;
}
const entries: Entry[] = [];
for (const part of ["1", "2"]) {
  const inPart = files.filter((f) => f.match[1] === part);
  if (!inPart.length) continue;
  mkdirSync(join(blind, `part${part}`));
  for (const key of shuffled) {
    const ts = inPart.find((f) => f.match[2]!.toLowerCase() === key && f.match[3] === "ts");
    const java = inPart.find((f) => f.match[2]!.toLowerCase() === key && f.match[3] === "java");
    if (!ts) continue;
    const letter = letterOf.get(key)!;
    const runnable = `part${part}/${letter}${java ? ".port" : ""}.ts`;
    const runnableText = scrub(readFileSync(join(dayDir, ts.name), "utf8"), true);
    writeFileSync(join(blind, runnable), runnableText);
    const entry = ENTRY_DECLARATION.exec(runnableText)?.[1] ?? "solve";
    let shown = runnable;
    if (java) {
      shown = `part${part}/${letter}.java`;
      writeFileSync(join(blind, shown), scrub(readFileSync(join(dayDir, java.name), "utf8"), false));
    }
    entries.push({ part, letter, shown, runnable, language: java ? "java" : "ts", entry });
  }
}

// --- the inputs ----------------------------------------------------------------
const inputs: { name: string; path: string; part?: string }[] = [];
const realInput = join(dayDir, "input.txt");
if (existsSync(realInput)) {
  copyFileSync(realInput, join(blind, "inputs/real.txt"));
  inputs.push({ name: "real.txt", path: join(blind, "inputs/real.txt") });
}
if (existsSync(siteDir)) {
  for (const sample of readdirSync(siteDir).filter((n) => /^sample.*\.txt$/.test(n))) {
    copyFileSync(join(siteDir, sample), join(blind, "inputs", sample));
    inputs.push({ name: sample, path: join(blind, "inputs", sample) });
  }
  if (existsSync(join(siteDir, "generator.ts"))) {
    const generator = (await import(join(siteDir, "generator.ts"))).default as (rng: ReturnType<typeof createRng>) => string;
    for (let i = 1; i <= seeds; i++) {
      const name = `generated-${i}.txt`;
      writeFileSync(join(blind, "inputs", name), generator(createRng(1000 + i)));
      inputs.push({ name, path: join(blind, "inputs", name) });
    }
  }
}
const extraInputs = flag("extra-inputs");
if (extraInputs) {
  for (const name of readdirSync(resolve(extraInputs)).filter((n) => n.endsWith(".txt")).sort()) {
    copyFileSync(join(resolve(extraInputs), name), join(blind, "inputs", name));
    const part = /-([12])\.txt$/.exec(name)?.[1];
    inputs.push({ name, path: join(blind, "inputs", name), ...(part ? { part } : {}) });
  }
}
const statement = flag("statement");
if (statement) copyFileSync(resolve(statement), join(blind, "statement.md"));

// --- a runner the reviewer can use ---------------------------------------------
writeFileSync(
  join(blind, "run.ts"),
  `// bun run.ts <part> <letter> <input file>: runs one solution on any input and prints what it prints.
import { copyFileSync, mkdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { existsSync } from "node:fs";
const [part, letter, input] = process.argv.slice(2);
const base = join(import.meta.dir, \`part\${part}\`, letter!);
const file = existsSync(base + ".port.ts") ? base + ".port.ts" : base + ".ts";
const sandbox = mkdtempSync(join(tmpdir(), "blind-"));
mkdirSync(join(sandbox, "day-${day}"));
copyFileSync(resolve(input!), join(sandbox, "day-${day}", "input.txt"));
process.chdir(sandbox);
// Each file's entry function, by file: \`solve\` unless the file uses that name itself.
const ENTRY: Record<string, string> = ${JSON.stringify(Object.fromEntries(entries.map((e) => [e.runnable, e.entry])))};
const mod = await import(file);
await mod[ENTRY[\`part\${part}/\${file.slice(base.length - letter!.length)}\`] ?? "solve"]();
`,
);

// --- every solution's answer on every input -------------------------------------
async function answerOf(entry: Entry, input: string): Promise<string> {
  const sandbox = join(tmpdir(), `blind-${day}-${Math.random().toString(36).slice(2)}`);
  mkdirSync(join(sandbox, `day-${day}`), { recursive: true });
  copyFileSync(input, join(sandbox, `day-${day}`, "input.txt"));
  const home = process.cwd();
  process.chdir(sandbox);
  const log = console.log;
  const lines: string[] = [];
  console.log = (...parts: unknown[]) => void lines.push(parts.map(String).join(" "));
  try {
    const mod = await import(join(blind, entry.runnable));
    await mod[entry.entry]();
    return lines.at(-1) ?? "(nothing printed)";
  } catch (e) {
    return `threw: ${e instanceof Error ? e.message : String(e)}`;
  } finally {
    console.log = log;
    process.chdir(home);
    rmSync(sandbox, { recursive: true, force: true });
  }
}

const review: DayReview | undefined = existsSync(join(siteDir, "review.ts"))
  ? (await import(join(siteDir, "review.ts"))).default
  : undefined;

let readme = `# Day ${day}, blind\n\nSolutions are named by letter only. A letter is the same author in both parts.\n`;
readme += `Run one with \`bun run.ts <part> <letter> <input file>\` from this folder.\n`;
readme += `Java solutions: judge \`X.java\`; \`X.port.ts\` is a faithful TypeScript port, there only to run it.\n`;
if (statement) readme += `\nThe puzzle statement is in statement.md.\n`;
const key: Record<string, string> = {};
for (const [k, letter] of letterOf) key[letter] = nameOf(k);

for (const part of ["1", "2"]) {
  const inPart = entries.filter((e) => e.part === part);
  if (!inPart.length) continue;
  const partReview = review?.[Number(part) as 1 | 2];
  readme += `\n## Part ${part}\n\n`;
  if (partReview?.problem) readme += `${partReview.problem}\n\n`;
  readme += `Files: ${inPart.map((e) => `\`${e.shown}\``).join(", ")}\n\n`;
  readme += `### Answers (Java ones from the port)\n\n| input | ${inPart.map((e) => e.letter).join(" | ")} |\n|---|${inPart.map(() => "---").join("|")}|\n`;
  for (const input of inputs) {
    if (input.part && input.part !== part) continue;
    const answers = [];
    for (const entry of inPart) answers.push((await answerOf(entry, input.path)).replace(/\|/g, "\\|").slice(0, 80));
    readme += `| ${input.name} | ${answers.join(" | ")} |\n`;
  }
  if (partReview) {
    // Performance is graded against one letter, the part's fastest (`fastestTimes`): best on the
    // scaled-up input, ties going to the real input. It gets a 10; every other letter is times slower.
    const timed = inPart.map((entry) => ({ entry, solution: partReview.solutions[key[entry.letter]!] }));
    const base = fastestTimes(partReview);
    const cell = (ms: number | undefined, best: number | undefined) =>
      ms === undefined ? "?" : `${ms} ms (${best ? (ms / best).toFixed(2) : "?"}× the fastest)`;
    readme += `
### Measured times (median; Java timed as Java on a warmed-up JVM, TypeScript on Bun)

`;
    readme += `| solution | real input |${partReview.scaledInput ? ` ${partReview.scaledInput} |` : ""}
|---|---|${partReview.scaledInput ? "---|" : ""}
`;
    for (const { entry, solution } of timed) {
      if (!solution) continue;
      const tag = isFastest(partReview, solution) ? " **the fastest: the base**" : "";
      readme += `| ${entry.letter} (${entry.language})${tag} | ${cell(solution.timeMs, base.timeMs)} |${partReview.scaledInput ? ` ${cell(solution.scaledMs, base.scaledMs)} |` : ""}
`;
    }
  }
}
writeFileSync(join(blind, "README.md"), readme);
writeFileSync(join(out, "key.json"), JSON.stringify(key, null, 2));
console.log(`Blind copy in ${blind} (${entries.length} solutions). Key in ${join(out, "key.json")}: never give it to the reviewer.`);
