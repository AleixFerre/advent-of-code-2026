/**
 * Building blocks shared by the link preview images (Open Graph): the site's
 * colors, its fonts and a tiny element builder for satori, plus the render to
 * PNG. Used at build time by the day previews (`link-preview.ts`) and by the
 * home image script (`scripts/render-home-og.ts`), so it sticks to what plain
 * Node can load: no Vite-only APIs.
 *
 * satori lays a frame out as SVG (text turned into paths, so no system fonts
 * are involved) and resvg rasterizes it to PNG.
 */
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { Resvg } from "@resvg/resvg-js";
import satori from "satori";

/** The site's tokens (see `ui/layouts/Layout.astro`): satori can't read CSS variables. */
export const C = {
  bg: "#f6f5fb",
  surface: "#ffffff",
  border: "#ebe9f2",
  borderStrong: "#d9d6e6",
  text: "#1e1b2e",
  muted: "#625e75",
  accent: "#2b45f5",
  inkSoft: "#c3ccff",
  gridDot: "#dfe4f7",
};

const require = createRequire(import.meta.url);
const font = (file: string) => readFile(require.resolve(`@fontsource/${file}`));

type Fonts = Parameters<typeof satori>[1]["fonts"];
let fonts: Promise<Fonts> | undefined;
function loadFonts(): Promise<Fonts> {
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
export type Style = Record<string, string | number>;
export interface Node {
  type: string;
  props: { style?: Style; children?: Child | Child[]; [key: string]: unknown };
}
type Child = Node | string;
export const h = (type: string, style: Style, children?: Child | Child[], attrs: Record<string, unknown> = {}): Node => ({
  type,
  props: { style, children, ...attrs },
});

/** An inline SVG as an image node. `svg` is the markup inside the `<svg>` element. */
export const svgImage = (width: number, height: number, viewBox: string, svg: string, style: Style = {}): Node =>
  h("img", { width, height, ...style }, undefined, {
    src: `data:image/svg+xml,${encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}">${svg}</svg>`,
    )}`,
  });

/** Renders `frame` (sized `width`×`height`) to PNG. */
export async function renderPng(frame: Node, width: number, height: number): Promise<Uint8Array<ArrayBuffer>> {
  const svg = await satori(frame as unknown as Parameters<typeof satori>[0], { width, height, fonts: await loadFonts() });
  return new Uint8Array(new Resvg(svg, { fitTo: { mode: "width", value: width } }).render().asPng());
}
