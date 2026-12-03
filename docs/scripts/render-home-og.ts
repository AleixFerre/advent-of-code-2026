/**
 * Renders the home page's link preview (Open Graph image) to
 * `public/og-image.png`: the site's title and tagline over a dotted page,
 * with boxes dropping into buckets on the right.
 *
 * The image is committed, so builds don't run this. Run it again after
 * changing the title, the year or this design:
 *
 *   bun run og:home
 */
import { writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { YEAR } from "../src/domain/calendar.ts";
import { PREVIEW } from "../src/domain/link-preview.ts";
import { STAR_VIEWBOX, starMarkup } from "../src/domain/star.ts";
import { C, h, renderPng, svgImage } from "../src/infrastructure/og-frame.ts";

/** The favicon's gold. */
const GOLD = "#f2c94c";
/** One cell of the page's dot grid, tiled as its background. */
const DOT = `data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24"><circle cx="12" cy="12" r="1.5" fill="${C.gridDot}"/></svg>`,
)}`;
const out = join(resolve(import.meta.dirname, ".."), "public", "og-image.png");

/** Three buckets with boxes stacked by value, and two more boxes still falling in. */
function buckets() {
  const box = (x: number, y: number, fill = C.accent) => `<rect x="${x}" y="${y}" width="26" height="26" rx="3" fill="${fill}"/>`;
  const bucket = (x: number) =>
    `<path d="M${x} 310V370H${x + 80}V310" fill="none" stroke="${C.accent}" stroke-width="3" stroke-linejoin="round"/>`;
  /** A 2-2-1 pyramid (or 2-1, or 1) centred in the bucket at `x`. */
  const stack = (x: number, rows: number[]) =>
    rows
      .map((count, row) => {
        const y = 340 - row * 28;
        const c = x + 40;
        return count === 2 ? box(c - 27, y) + box(c + 1, y) : box(c - 13, y);
      })
      .join("");
  const falling = (cx: number, top: number, y: number) =>
    `<path d="M${cx} ${top}V${y - 10}" stroke="${C.inkSoft}" stroke-width="2" stroke-dasharray="5 5"/>` +
    box(cx - 13, y, C.inkSoft);

  return svgImage(
    320,
    380,
    "0 0 320 380",
    [
      falling(158, 20, 150),
      falling(258, 68, 210),
      bucket(18),
      bucket(118),
      bucket(218),
      stack(18, [2, 2, 1]),
      stack(118, [2, 1]),
      stack(218, [1]),
    ].join(""),
    { alignSelf: "flex-end", marginBottom: 20 },
  );
}

const text = h("div", { flex: 1, display: "flex", flexDirection: "column", justifyContent: "center", gap: 26 }, [
  svgImage(72, 72, STAR_VIEWBOX, starMarkup(GOLD)),
  h(
    "div",
    {
      display: "flex",
      flexDirection: "column",
      fontFamily: "Space Grotesk",
      fontSize: 92,
      fontWeight: 700,
      lineHeight: 1.02,
      letterSpacing: -1.5,
      color: C.text,
    },
    [h("div", {}, "Animated"), h("div", {}, "Advent of Code"), h("div", { color: C.accent }, String(YEAR))],
  ),
  h("div", { fontSize: 30, fontWeight: 500, color: C.muted }, "A visualization of every puzzle"),
]);

const frame = h(
  "div",
  { width: PREVIEW.width, height: PREVIEW.height, display: "flex", flexDirection: "column", fontFamily: "Inter" },
  [
    h("div", { height: 10, background: C.accent }),
    h(
      "div",
      {
        flex: 1,
        display: "flex",
        padding: "0 100px 0 80px",
        backgroundColor: C.bg,
        backgroundImage: `url("${DOT}")`,
        backgroundSize: "24px 24px",
        backgroundRepeat: "repeat",
      },
      [text, buckets()],
    ),
  ],
);

await writeFile(out, await renderPng(frame, PREVIEW.width, PREVIEW.height));
console.log(`Wrote ${out}`);
