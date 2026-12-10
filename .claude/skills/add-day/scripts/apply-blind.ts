/**
 * Writes the blind reviewer's grades into a day's `review.ts`.
 *
 *   bun .claude/skills/add-day/scripts/apply-blind.ts <day> --from <dir made by blind.ts>
 *
 * Reads `<dir>/key.json` (letter → author) and `<dir>/review.json` (the
 * reviewer's answer, by part and letter). For every solution it takes the
 * reviewer's four scores, pros and cons. Performance is arithmetic: the note
 * is recomputed from the times against the part's fastest solution
 * (`performanceIn`), the reference treated like everyone, and the script
 * stops if the reviewer's note differs. It keeps from the current `review.ts` the part's `problem`
 * and `scaledInput`, and each solution's `language`, `timeMs`, `scaledMs` and
 * `approach`. The reviewer's approach is used only where there is none yet.
 * Run it from the repo root; the file is then formatted with Prettier.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { REFERENCE } from "../../../../docs/src/domain/author";
import { performanceIn, type DayReview, type PartReview, type SolutionReview } from "../../../../docs/src/domain/review";

const args = process.argv.slice(2);
const day = Number(args[0]);
const fromFlag = args[args.indexOf("--from") + 1];
if (!Number.isInteger(day) || !args.includes("--from") || !fromFlag) {
  console.error("Usage: bun .claude/skills/add-day/scripts/apply-blind.ts <day> --from <dir>");
  process.exit(1);
}
const from = resolve(fromFlag);
const root = resolve(import.meta.dir, "../../../..");
const reviewPath = join(root, "docs/src/days", `day-${String(day).padStart(2, "0")}`, "review.ts");

interface BlindGrade {
  approach?: string;
  scores: { correctness: number; performance?: number; readability: number; idiomatic: number };
  pros: string[];
  cons: string[];
}
const key: Record<string, string> = JSON.parse(readFileSync(join(from, "key.json"), "utf8"));
const blind: Record<string, Record<string, BlindGrade>> = JSON.parse(readFileSync(join(from, "review.json"), "utf8"));
const current: DayReview = existsSync(reviewPath) ? (await import(reviewPath)).default : {};

const result: DayReview = {};
for (const part of [1, 2] as const) {
  const grades = blind[part];
  if (!grades) {
    // A part no one sent code for has nothing to grade, but it still counts as a 0 for everyone: keep it.
    const kept = current[part];
    if (kept && Object.keys(kept.solutions).length === 0) result[part] = kept;
    continue;
  }
  const before: Partial<PartReview> = current[part] ?? {};
  const solutions: PartReview["solutions"] = {};
  const timesOf = (name: string) => before.solutions?.[name];

  // Team members in their usual order, the reference last.
  const names = Object.entries(key)
    .filter(([letter]) => grades[letter])
    .map(([, name]) => name)
    .sort((a, b) => Number(a === REFERENCE.name) - Number(b === REFERENCE.name) || a.localeCompare(b));
  for (const name of names) {
    const letter = Object.keys(key).find((l) => key[l] === name)!;
    const grade = grades[letter]!;
    const old = timesOf(name);
    if (old?.timeMs === undefined) throw new Error(`Part ${part}, ${name}: no timeMs in review.ts. Benchmark first.`);
    const performance = performanceIn(before as PartReview, old)!;
    if (grade.scores.performance !== undefined && grade.scores.performance !== performance) {
      throw new Error(
        `Part ${part}, letter ${letter}: the reviewer gave performance ${grade.scores.performance}, the times give ${performance}. Send it back.`,
      );
    }
    const solution: SolutionReview = {
      ...(old.language ? { language: old.language } : {}),
      approach: old.approach || grade.approach || "",
      scores: {
        correctness: grade.scores.correctness,
        performance,
        readability: grade.scores.readability,
        idiomatic: grade.scores.idiomatic,
      },
      timeMs: old.timeMs,
      ...(old.scaledMs !== undefined ? { scaledMs: old.scaledMs } : {}),
      pros: grade.pros,
      cons: grade.cons,
    };
    solutions[name] = solution;
  }
  result[part] = {
    problem: before.problem ?? "",
    ...(before.scaledInput ? { scaledInput: before.scaledInput } : {}),
    solutions,
  };
}

/** Part keys as numbers and each `scores` on one line, as the hand-written reviews have them. */
function compact(json: string): string {
  return json
    .replace(/^(\s*)"([12])": \{/gm, "$1$2: {")
    .replace(/"scores": \{([^}]*)\}/g, (_, body: string) => `"scores": { ${body.trim().split(/,\s*/).join(", ")} }`);
}

const source = `import { defineReview } from "../../domain/review";

// Graded blind: the reviewer saw every file under a letter, the reference's too.
export default defineReview(${compact(JSON.stringify(result, null, 2))});
`;
writeFileSync(reviewPath, source);
const prettier = Bun.spawnSync(
  [
    process.execPath,
    "x",
    "prettier",
    "--no-config",
    "--print-width",
    "140",
    "--trailing-comma",
    "all",
    "--quote-props",
    "as-needed",
    "--end-of-line",
    "lf",
    "--write",
    reviewPath,
  ],
  { cwd: root, stdout: "inherit", stderr: "inherit" },
);
if (prettier.exitCode !== 0) console.error("Prettier failed: the file is written, but unformatted.");
console.log(`Wrote ${reviewPath}`);
