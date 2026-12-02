/**
 * Renders a day's link preview (Open Graph image) at build time: a frame
 * styled like the site (white header bar, lilac page, white card) with the
 * day number on the left and a capture of the day's visualization in the card
 * (`src/days/day-XX/og-capture.png`, made by `bun run og:capture`). Days without a
 * capture get the number alone.
 *
 * satori lays the frame out as SVG (text turned into paths, so no system
 * fonts are involved) and resvg rasterizes it to PNG.
 */
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { Resvg } from "@resvg/resvg-js";
import satori from "satori";
import { YEAR } from "../domain/calendar";
import { PARTS, type Day } from "../domain/day";
import { PREVIEW, PREVIEW_LAYOUT as L } from "../domain/link-preview";

/** The site's tokens (see `ui/layouts/Layout.astro`): satori can't read CSS variables. */
const C = {
  bg: "#f6f5fb",
  surface: "#ffffff",
  border: "#ebe9f2",
  borderStrong: "#d9d6e6",
  text: "#1e1b2e",
  muted: "#625e75",
  accent: "#2b45f5",
  gridDot: "#dfe4f7",
};

/** Captures as data URLs, by day number. */
const captures = new Map(
  Object.entries(
    import.meta.glob<string>("../days/day-*/og-capture.png", { query: "?inline", import: "default", eager: true }),
  ).map(([path, url]) => [Number(/day-(\d+)\//.exec(path)![1]), url]),
);

const require = createRequire(import.meta.url);
const font = (file: string) => readFile(require.resolve(`@fontsource/${file}`));

let fonts: Promise<Parameters<typeof satori>[1]["fonts"]> | undefined;
function loadFonts() {
  return (fonts ??= Promise.all([
    font("space-grotesk/files/space-grotesk-latin-700-normal.woff"),
    font("inter/files/inter-latin-500-normal.woff"),
    font("inter/files/inter-latin-700-normal.woff"),
  ]).then(([display, body, bodyBold]) => [
    { name: "Space Grotesk", data: display, weight: 700, style: "normal" },
    { name: "Inter", data: body, weight: 500, style: "normal" },
    { name: "Inter", data: bodyBold, weight: 700, style: "normal" },
  ]));
}

// A tiny element builder: satori takes React-like nodes, no JSX needed.
type Style = Record<string, string | number>;
interface Node {
  type: string;
  props: { style?: Style; children?: Child | Child[]; [key: string]: unknown };
}
type Child = Node | string;
const h = (type: string, style: Style, children?: Child | Child[], attrs: Record<string, unknown> = {}): Node => ({
  type,
  props: { style, children, ...attrs },
});

const STAR = "M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3l-5.9 3.3 1.3-6.6-4.9-4.6 6.6-.8z";
const star = (earned: boolean) =>
  h("img", { width: 34, height: 34 }, undefined, {
    src: `data:image/svg+xml,${encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="${STAR}" fill="${earned ? C.accent : C.borderStrong}"/></svg>`,
    )}`,
  });

const eyebrow = (text: string) =>
  h("div", { fontSize: 17, fontWeight: 700, letterSpacing: 2, color: C.muted, textTransform: "uppercase" }, text);

function frame(day: Day, stars: number): Node {
  const capture = captures.get(day.number);
  const number = String(day.number).padStart(2, "0");

  const header = h(
    "div",
    {
      height: L.header,
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      padding: `0 ${L.padX}px`,
      background: C.surface,
      borderBottom: `1px solid ${C.border}`,
    },
    [
      h("div", { fontFamily: "Space Grotesk", fontSize: 30, fontWeight: 700, color: C.text }, `Advent of Code ${YEAR}`),
      eyebrow(`December ${YEAR}`),
    ],
  );

  const aside = h(
    "div",
    { width: L.aside, display: "flex", flexDirection: "column", justifyContent: "center", gap: 10 },
    [
      eyebrow("Day"),
      h(
        "div",
        {
          fontFamily: "Space Grotesk",
          fontSize: 200,
          fontWeight: 700,
          lineHeight: 0.9,
          letterSpacing: -8,
          color: C.accent,
          marginLeft: -8,
        },
        number,
      ),
      ...(day.puzzleTitle
        ? [
            h(
              "div",
              { fontFamily: "Space Grotesk", fontSize: 34, fontWeight: 700, lineHeight: 1.15, color: C.text, lineClamp: 3, display: "block" },
              day.puzzleTitle,
            ),
          ]
        : []),
      h("div", { display: "flex", gap: 6, marginTop: 8 }, PARTS.map((part) => star(part <= stars))),
    ],
  );

  const card = h(
    "div",
    {
      flex: 1,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      overflow: "hidden",
      background: C.surface,
      backgroundImage: `radial-gradient(circle, ${C.gridDot} 1px, transparent 1.2px)`,
      backgroundSize: "16px 16px",
      border: `1px solid ${C.border}`,
      borderRadius: 18,
    },
    capture
      ? h("img", { width: "100%", height: "100%", objectFit: "cover" }, undefined, { src: capture })
      : h("div", { fontFamily: "Space Grotesk", fontSize: 72, fontWeight: 700, color: C.borderStrong }, day.label),
  );

  return h(
    "div",
    {
      width: PREVIEW.width,
      height: PREVIEW.height,
      display: "flex",
      flexDirection: "column",
      background: C.bg,
      fontFamily: "Inter",
    },
    [
      header,
      h(
        "div",
        {
          flex: 1,
          display: "flex",
          gap: L.gap,
          padding: `${L.padTop}px ${L.padX}px ${L.padBottom}px`,
        },
        [aside, card],
      ),
    ],
  );
}

/** The day's link preview as a PNG. `stars` is the number of solved parts. */
export async function renderLinkPreview(day: Day, stars: number): Promise<Uint8Array<ArrayBuffer>> {
  const svg = await satori(frame(day, stars) as unknown as Parameters<typeof satori>[0], {
    width: PREVIEW.width,
    height: PREVIEW.height,
    fonts: await loadFonts(),
  });
  return new Uint8Array(new Resvg(svg, { fitTo: { mode: "width", value: PREVIEW.width } }).render().asPng());
}
