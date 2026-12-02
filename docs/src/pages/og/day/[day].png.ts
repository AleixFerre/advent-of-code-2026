/** Each day's link preview image, rendered at build time: /og/day/N.png. */
import type { APIRoute, GetStaticPaths } from "astro";
import { starsFor } from "../../../application/stars";
import { catalog, solutions } from "../../../container";
import type { Day } from "../../../domain/day";
import { renderLinkPreview } from "../../../infrastructure/link-preview";

export const getStaticPaths = (() =>
  catalog.days.map((day) => ({
    params: { day: String(day.number) },
    props: { day },
  }))) satisfies GetStaticPaths;

export const GET: APIRoute<{ day: Day }> = async ({ props: { day } }) => {
  const png = await renderLinkPreview(day, await starsFor(solutions, day.number));
  return new Response(png, { headers: { "Content-Type": "image/png" } });
};
