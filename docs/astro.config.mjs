// @ts-check
import { readdirSync, utimesSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig } from "astro/config";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));

/**
 * Vite only watches the docs folder, so an edited solution (../day-N/*.ts)
 * kept showing the code it had when the dev server first read it. Watching
 * the day folders too makes the code panel follow the edits.
 *
 * A new or deleted solution file is another story: the list of solutions
 * (`import.meta.glob` in vite-solution-repository.ts) stays the one the
 * server started with, so its tab never shows up. Astro restarts the dev
 * server when this config changes, so touching it reloads the list.
 */
function watchSolutions() {
  return {
    name: "watch-solutions",
    /** @param {import("vite").ViteDevServer} server */
    configureServer(server) {
      const days = readdirSync(repoRoot).filter((name) => /^day-\d+$/.test(name));
      server.watcher.add(days.map((day) => repoRoot + day));

      const solution = /[\\/]day-\d+[\\/]day\d+[^\\/]*\.ts$/;
      const restart = (/** @type {string} */ file) => {
        if (!solution.test(file)) return;
        const now = new Date();
        utimesSync(fileURLToPath(import.meta.url), now, now);
      };
      server.watcher.on("add", restart);
      server.watcher.on("unlink", restart);
    },
  };
}

// ASTRO_SITE / ASTRO_BASE let you deploy under a sub-path (e.g. GitHub Pages:
// ASTRO_SITE=https://<user>.github.io ASTRO_BASE=/advent-of-code-2026).
export default defineConfig({
  site: process.env.ASTRO_SITE,
  base: process.env.ASTRO_BASE ?? "/",
  trailingSlash: "always",
  vite: {
    plugins: [watchSolutions()],
    server: {
      // Allow the dev server to read the solutions' code (../day-N/dayN.ts) from the repo root.
      fs: { allow: [".."] },
    },
  },
});
