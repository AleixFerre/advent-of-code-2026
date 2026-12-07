// Scaffolds the next Advent of Code day: `bun run new-day [N]`
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';

const fail = (msg: string): never => {
  console.error(msg);
  process.exit(1);
};

const existing = readdirSync('.')
  .map(d => /^day-(\d+)$/.exec(d)?.[1])
  .filter((n): n is string => n !== undefined)
  .map(Number);
const arg = process.argv[2];
const n = arg ? parseInt(arg) : Math.max(0, ...existing) + 1;
if (!Number.isInteger(n) || n < 1) fail(`Invalid day number: ${arg}`);

const dir = `day-${n}`;
if (existsSync(dir)) fail(`${dir}/ already exists, not touching it.`);

// index.ts: check daysFunctions has exactly n-1 entries before writing anything
const indexPath = 'index.ts';
const index = readFileSync(indexPath, 'utf-8');
const eol = index.includes('\r\n') ? '\r\n' : '\n';
const start = index.indexOf('= [', index.indexOf('const daysFunctions')) + 2;
let depth = 0;
let entries = 0;
let end = -1;
for (let i = start; i < index.length && end < 0; i++) {
  if (index[i] === '[') {
    depth++;
    if (depth === 2) entries++;
  } else if (index[i] === ']') {
    depth--;
    if (depth === 0) end = i;
  }
}
if (start < 2 || end < 0)
  fail('Could not find the daysFunctions array in index.ts.');
if (entries !== n - 1) {
  fail(
    `daysFunctions has ${entries} entries; day ${n} must be entry ${n}. Fix index.ts first.`
  );
}

// Day files
const part = (fn: string) => `export async function ${fn}() {
  const path = '${dir}/input.txt';
  const lines = (await Bun.file(path).text()).split('\\n');

  let total = 0;

  console.log(total);
}
`;
mkdirSync(dir);
writeFileSync(`${dir}/day${n}-1-aleix.ts`, part(`day${n}`));
writeFileSync(`${dir}/day${n}-2-aleix.ts`, part(`day${n}_2`));
writeFileSync(`${dir}/input.txt`, '');

// Wire into index.ts: imports after the last import, entry at the end of daysFunctions
const imports =
  `import { day${n} } from './${dir}/day${n}-1-aleix';${eol}` +
  `import { day${n}_2 } from './${dir}/day${n}-2-aleix';${eol}`;
const lastImport = [...index.matchAll(/^import .*$/gm)].at(-1)!;
const afterImports = index.indexOf(eol, lastImport.index!) + eol.length;
const closeLine = index.lastIndexOf(eol, end) + eol.length;
writeFileSync(
  indexPath,
  index.slice(0, afterImports) +
    imports +
    index.slice(afterImports, closeLine) +
    `  [day${n}, day${n}_2],${eol}` +
    index.slice(closeLine)
);

writeFileSync('.env', `DAY=${n}`);

console.log(
  `Day ${n} ready: ${dir}/day${n}-1-aleix.ts, ${dir}/day${n}-2-aleix.ts, empty input.txt; index.ts wired; .env set to DAY=${n}.`
);
