// Screenshots a page of the running site after a few waits, and reports page
// errors, to check a visualization or the ranking without opening a browser.
// Uses the Chrome or Edge already installed (playwright-core from docs/).
//
//   node .claude/skills/add-day/scripts/shot.mjs <url> <out.png> <wait-ms>... [--dark] [--width 1440] [--height 900] [--pick <value>]...
//
// One screenshot per wait, named out-0.png, out-1.png...: e.g. 2500 4000 takes
// one 2.5 s after load and another 4 s later. The dev server is usually on
// http://localhost:4321 (`cd docs && bun run dev`); a day's page is
// /day/<N>/part/<1|2>/<aleix|arnau|joel|reference>/.
//
// --pick <value> chooses that value in whichever of the stage's selects offers
// it (e.g. --pick race), before the waits start. Repeat it for several.
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(fileURLToPath(new URL("../../../../docs/package.json", import.meta.url)));
const { chromium } = require("playwright-core");

const argv = process.argv.slice(2);
const take = (name) => {
  const i = argv.indexOf(`--${name}`);
  return i < 0 ? undefined : argv.splice(i, name === "dark" ? 1 : 2).at(1) ?? true;
};
const dark = take("dark");
const picks = [];
for (let pick; (pick = take("pick")) !== undefined; ) picks.push(pick);
const width = Number(take("width") ?? 1440);
const height = Number(take("height") ?? 900);
const [url, out, ...waits] = argv;
if (!url || !out || waits.length === 0) {
  console.error("Usage: node shot.mjs <url> <out.png> <wait-ms>... [--dark] [--width 1440] [--height 900]");
  process.exit(1);
}

let browser;
for (const channel of ["chrome", "msedge"]) {
  try {
    browser = await chromium.launch({ channel });
    break;
  } catch {}
}
if (!browser) throw new Error("No Chrome or Edge found");

const page = await browser.newPage({ viewport: { width, height }, colorScheme: dark ? "dark" : "light" });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
await page.goto(url, { waitUntil: "networkidle" });
for (const value of picks) {
  const select = page.locator(`[data-options] select:has(option[value="${value}"])`).first();
  await select.waitFor();
  await select.selectOption(value);
}
for (const [i, wait] of waits.entries()) {
  await page.waitForTimeout(Number(wait));
  await page.screenshot({ path: out.replace(/\.png$/, `-${i}.png`) });
}
console.log(errors.length ? errors.join("\n") : "no errors");
await browser.close();
