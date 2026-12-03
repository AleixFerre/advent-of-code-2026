/**
 * Captures each day's visualization for its link preview (Open Graph image).
 *
 * Serves the built site (`dist/`), opens every day that has a visualization,
 * jumps to the frame its `meta.ts` asks for (`previewFrame`, the last one by
 * default) and saves the canvas as `src/days/day-XX/og-capture.png`. The build then
 * frames that capture with the day number (see `src/infrastructure/link-preview.ts`).
 *
 * The captures are committed, so the CI build needs no browser. Run it again
 * after changing a visualization:
 *
 *   bun run og:capture
 *
 * Uses the Chrome or Edge already installed (no browser download).
 */
import { readFile, readdir, stat, writeFile } from "node:fs/promises";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { extname, join, normalize, resolve } from "node:path";
import { chromium, type Browser } from "playwright-core";
import { CAPTURE, CAPTURE_SCALE } from "../src/domain/link-preview.ts";

const root = resolve(import.meta.dirname, "..");
const dist = join(root, "dist");
const daysDir = join(root, "src", "days");

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".json": "application/json",
  ".txt": "text/plain; charset=utf-8",
};

/** A static server for `dist/`, on a free port. */
async function serve(): Promise<{ server: Server; origin: string }> {
  const server = createServer(async (req, res) => {
    const path = decodeURIComponent(new URL(req.url ?? "/", "http://x").pathname);
    let file = normalize(join(dist, path));
    if (!file.startsWith(dist)) return res.writeHead(403).end();
    try {
      if ((await stat(file)).isDirectory()) file = join(file, "index.html");
      const body = await readFile(file);
      res.writeHead(200, { "Content-Type": TYPES[extname(file)] ?? "application/octet-stream" }).end(body);
    } catch {
      res.writeHead(404).end();
    }
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  return { server, origin: `http://127.0.0.1:${(server.address() as AddressInfo).port}` };
}

async function launch(): Promise<Browser> {
  for (const channel of ["chrome", "msedge", undefined]) {
    try {
      return await chromium.launch({ channel });
    } catch {
      /* not installed: try the next one */
    }
  }
  throw new Error("No Chrome or Edge found. Install one, or run `bunx playwright install chromium`.");
}

/** Day folders that have a visualization to capture, as [number, folder]. */
async function daysWithVisualization(): Promise<[number, string][]> {
  const days: [number, string][] = [];
  for (const name of await readdir(daysDir)) {
    const match = /^day-(\d+)$/.exec(name);
    if (!match) continue;
    const files = await readdir(join(daysDir, name));
    if (files.includes("visualization.ts")) days.push([Number(match[1]), join(daysDir, name)]);
  }
  return days.sort((a, b) => a[0] - b[0]);
}

try {
  await stat(join(dist, "index.html"));
} catch {
  console.error("No build found: run `bun run build` first (or use `bun run og:capture`, which builds).");
  process.exit(1);
}

const { server, origin } = await serve();
const browser = await launch();
// Link previews are always light, whatever the machine running this prefers.
const page = await browser.newPage({
  viewport: { width: 1600, height: 1100 },
  deviceScaleFactor: CAPTURE_SCALE,
  colorScheme: "light",
});
page.on("pageerror", (error) => console.error(`  page error: ${error.message}`));

try {
  for (const [day, folder] of await daysWithVisualization()) {
    await page.goto(`${origin}/day/${day}/`);
    // The canvas at exactly the card's size, without the page's frame around it.
    await page.addStyleTag({
      content: `[data-stage] canvas {
        flex: none !important; width: ${CAPTURE.width}px !important; height: ${CAPTURE.height}px !important;
        min-height: 0 !important; max-height: none !important; aspect-ratio: auto !important; border: none !important;
      }`,
    });
    // A timeline shows its chapters bar once loaded.
    await page.waitForSelector("[data-chapters]:not([hidden])", { timeout: 15_000 });

    const frame = await page.evaluate(async () => {
      const stage = document.querySelector<HTMLElement>("[data-stage]")!;
      const play = stage.querySelector<HTMLButtonElement>("[data-play]")!;
      if (play.hasAttribute("data-playing")) play.click();
      const share = Number(stage.dataset.previewFrame ?? 1);
      const seek = stage.querySelector<HTMLInputElement>("[data-seek]")!;
      seek.value = String(Number(seek.max) * share);
      seek.dispatchEvent(new Event("input", { bubbles: true }));
      // Two frames: the seek draws right away, the resize from the style tag may land after.
      await new Promise(requestAnimationFrame);
      await new Promise(requestAnimationFrame);
      return share;
    });

    const out = join(folder, "og-capture.png");
    await writeFile(out, new Uint8Array(await page.locator("[data-stage] canvas").screenshot()));
    console.log(`Day ${day}: frame ${Math.round(frame * 100)}% -> ${out}`);
  }
} finally {
  await browser.close();
  server.close();
}
