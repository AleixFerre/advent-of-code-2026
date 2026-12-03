/**
 * Renders a day's link preview (Open Graph image) at build time: a frame
 * styled like the site (white header bar, lilac page, white card) with the
 * day number on the left and a capture of the day's visualization in the card
 * (`src/days/day-XX/og-capture.png`, made by `bun run og:capture`). Days without a
 * capture get the number alone.
 */
import { YEAR } from "../domain/calendar";
import { PARTS, type Day } from "../domain/day";
import { PREVIEW, PREVIEW_LAYOUT as L } from "../domain/link-preview";
import { STAR_VIEWBOX, starMarkup } from "../domain/star";
import { C, h, renderPng, svgImage, type Node } from "./og-frame";

/** Captures as data URLs, by day number. */
const captures = new Map(
  Object.entries(
    import.meta.glob<string>("../days/day-*/og-capture.png", { query: "?inline", import: "default", eager: true }),
  ).map(([path, url]) => [Number(/day-(\d+)\//.exec(path)![1]), url]),
);

const star = (earned: boolean) =>
  svgImage(34, 34, STAR_VIEWBOX, starMarkup(earned ? C.accent : C.borderStrong));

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
      h("div", { fontFamily: "Space Grotesk", fontSize: 30, fontWeight: 700, color: C.text }, `Animated Advent of Code ${YEAR}`),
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
export function renderLinkPreview(day: Day, stars: number): Promise<Uint8Array<ArrayBuffer>> {
  return renderPng(frame(day, stars), PREVIEW.width, PREVIEW.height);
}
