// @ts-check
import { defineConfig } from "astro/config";

// ASTRO_SITE / ASTRO_BASE let you deploy under a sub-path (e.g. GitHub Pages:
// ASTRO_SITE=https://<user>.github.io ASTRO_BASE=/advent-of-code-2026).
export default defineConfig({
  site: process.env.ASTRO_SITE,
  base: process.env.ASTRO_BASE ?? "/",
  trailingSlash: "always",
  vite: {
    server: {
      // Allow the dev server to read the solutions' code (../day-N/dayN.ts) from the repo root.
      fs: { allow: [".."] },
    },
  },
});
