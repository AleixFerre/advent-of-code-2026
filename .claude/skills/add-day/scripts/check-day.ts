/**
 * Checks that a day is complete before it's reported or committed, so nothing
 * depends on someone noticing a gap: every solution file reviewed, timed,
 * registered in the runner and traced by the visualization.
 *
 *   bun .claude/skills/add-day/scripts/check-day.ts [<day>...]      (no day: every day in the repo)
 *
 * Run it from the repo root. It prints one ✗ per problem (exit code 1) and
 * a ! per thing to confirm by hand; a day with neither prints ✓.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { join, resolve } from "node:path";
import { authorOf, REFERENCE, TEAM } from "../../../../docs/src/domain/author";
import { CRITERIA, performanceIn, type DayReview } from "../../../../docs/src/domain/review";

const root = resolve(import.meta.dir, "../../../..");
const requested = process.argv.slice(2).map(Number);
const days = requested.length
  ? requested
  : readdirSync(root)
      .map((name) => /^day-(\d+)$/.exec(name)?.[1])
      .filter((n): n is string => n !== undefined)
      .map(Number)
      .sort((a, b) => a - b);

const runner = readFileSync(join(root, "index.ts"), "utf8");
const SITE_FILES = ["meta.ts", "review.ts", "model.ts", "visualization.ts", "generator.ts", "sample.txt", "trace.test.ts", "generator.test.ts", "og-capture.png"];
let failed = false;

for (const day of days) {
  const errors: string[] = [];
  const warnings: string[] = [];
  const dayDir = join(root, `day-${day}`);
  const siteDir = join(root, "docs/src/days", `day-${String(day).padStart(2, "0")}`);
  if (!existsSync(dayDir)) {
    console.log(`Day ${day}: ✗ no day-${day}/ folder`);
    failed = true;
    continue;
  }

  // --- the solution files ----------------------------------------------------------
  const pattern = new RegExp(`^day${day}-([12])-([a-z][\\w-]*)\\.(ts|java)$`, "i");
  const files = readdirSync(dayDir)
    .map((name) => ({ name, match: pattern.exec(name) }))
    .filter((f): f is { name: string; match: RegExpExecArray } => f.match !== null)
    .map(({ name, match }) => ({ name, part: Number(match[1]) as 1 | 2, key: match[2]!.toLowerCase(), ext: match[3]! }));
  const known = new Map([...TEAM.map((m) => [m.name.toLowerCase(), m.name] as const), [REFERENCE.name.toLowerCase(), REFERENCE.name]]);

  /** One entry per part and author: the file the site shows and whether it's Java. */
  const solutions: { part: 1 | 2; name: string; shown: string; java: boolean }[] = [];
  for (const f of files) {
    const name = known.get(f.key);
    if (!name) {
      errors.push(`${f.name}: "${f.key}" is not in TEAM (docs/src/domain/author.ts) nor the reference`);
      continue;
    }
    if (f.ext === "java") {
      if (!files.some((g) => g.part === f.part && g.key === f.key && g.ext === "ts")) errors.push(`${f.name} has no TypeScript port beside it`);
      continue;
    }
    const source = readFileSync(join(dayDir, f.name), "utf8");
    const credited = authorOf(source).name;
    if (credited !== name) errors.push(`${f.name}: its credits line says ${credited}, the file name says ${name}`);
    const java = files.some((g) => g.part === f.part && g.key === f.key && g.ext === "java");
    if (java && !/ported from java/i.test(source)) errors.push(`${f.name}: a Java port without "(ported from Java)" in its credits line`);
    if (!runner.includes(`./day-${day}/${f.name.replace(/\.ts$/, "")}'`)) errors.push(`${f.name} is not imported in index.ts`);
    solutions.push({ part: f.part, name, shown: java ? f.name.replace(/\.ts$/, ".java") : f.name, java });
  }
  if (spawnSync("git", ["ls-files", "--error-unmatch", `day-${day}/input.txt`], { cwd: root }).status === 0) {
    errors.push(`day-${day}/input.txt is committed: it's personal, remove it from git`);
  }

  // --- the site's files -------------------------------------------------------------
  if (!existsSync(siteDir)) errors.push(`no ${siteDir}`);
  else {
    for (const file of SITE_FILES) if (!existsSync(join(siteDir, file))) errors.push(`missing docs/src/days/${siteDir.split(/[\\/]/).at(-1)}/${file}`);
    for (const sample of readdirSync(siteDir).filter((n) => /^sample.*\.txt$/.test(n))) {
      if (/\r?\n$/.test(readFileSync(join(siteDir, sample), "utf8"))) errors.push(`${sample} ends with a line break (inputs have none)`);
    }
    for (const file of readdirSync(siteDir).filter((n) => n.endsWith(".ts") && !n.endsWith(".test.ts"))) {
      if (/input\.txt/.test(readFileSync(join(siteDir, file), "utf8"))) errors.push(`${file} mentions input.txt: the site never reads the real input`);
    }
    const traces = existsSync(join(siteDir, "trace.test.ts")) ? readFileSync(join(siteDir, "trace.test.ts"), "utf8") : "";
    for (const s of solutions) if (traces && !traces.includes(s.shown)) errors.push(`trace.test.ts never checks ${s.shown}`);
  }

  // --- the reviews ------------------------------------------------------------------
  const reviewPath = join(siteDir, "review.ts");
  const review: DayReview | undefined = existsSync(reviewPath) ? (await import(reviewPath)).default : undefined;
  for (const part of [1, 2] as const) {
    const inPart = solutions.filter((s) => s.part === part);
    const partReview = review?.[part];
    if (!partReview) {
      if (inPart.length) errors.push(`part ${part} has code but no review entry`);
      else if (part === 2 && review?.[1]) warnings.push(`no part 2 entry: if its statement is out, add { problem, solutions: {} } (a 0 for everyone)`);
      continue;
    }
    if (!partReview.problem?.trim()) errors.push(`part ${part}: no problem`);
    if (inPart.length && !partReview.scaledInput) errors.push(`part ${part}: no scaledInput`);
    for (const reviewed of Object.keys(partReview.solutions)) {
      if (!inPart.some((s) => s.name === reviewed)) errors.push(`part ${part}: ${reviewed} is reviewed but has no file (no code, no review)`);
    }
    for (const s of inPart) {
      const r = partReview.solutions[s.name];
      const where = `part ${part}, ${s.name}`;
      if (!r) {
        errors.push(`${where}: has ${s.shown} but no review`);
        continue;
      }
      if (s.java !== (r.language === "java")) errors.push(`${where}: language should be ${s.java ? '"java"' : "TypeScript (unset)"}`);
      if (r.timeMs === undefined) errors.push(`${where}: no timeMs`);
      if (r.scaledMs === undefined) errors.push(`${where}: no scaledMs`);
      if (!r.approach?.trim()) errors.push(`${where}: no approach`);
      if (!r.pros.length) errors.push(`${where}: no pros (still the skeleton's placeholder?)`);
      for (const c of CRITERIA) {
        const v = r.scores[c];
        if (!Number.isInteger(v) || v < 0 || v > 10) errors.push(`${where}: ${c} is ${v}, not an integer from 0 to 10`);
      }
      const performance = performanceIn(partReview, r);
      if (performance !== undefined && performance !== r.scores.performance) {
        errors.push(`${where}: performance is ${r.scores.performance}, its times give ${performance}`);
      }
    }
  }

  failed ||= errors.length > 0;
  const head = `Day ${day} (${solutions.length} solution${solutions.length === 1 ? "" : "s"})`;
  if (!errors.length && !warnings.length) console.log(`${head}: ✓`);
  else console.log([`${head}:`, ...errors.map((e) => `  ✗ ${e}`), ...warnings.map((w) => `  ! ${w}`)].join("\n"));
}
process.exit(failed ? 1 : 0);
