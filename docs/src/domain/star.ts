/**
 * The site's star, on a 24×24 grid: a chunky five-point star (inner points at
 * about half the outer radius) whose corners are rounded by a stroke in the
 * same colour. One shape for the favicon (`public/favicon.svg`, a copy: keep
 * it in sync), the stars on the page (`ui/components/Star.astro`) and the
 * link preview images.
 * No imports: the preview scripts load this file directly with Node.
 */

export const STAR_VIEWBOX = "0 0 24 24";

export const STAR_PATH =
  "M12 2.9L15.06 8.69L21.51 9.81L16.95 14.51L17.88 20.99L12 18.1L6.12 20.99L7.05 14.51L2.49 9.81L8.94 8.69Z";

/** Width of the stroke that rounds the corners. */
export const STAR_STROKE = 2;

/** The star as SVG markup (the inside of an `<svg>` element), in `color`. */
export const starMarkup = (color: string) =>
  `<path d="${STAR_PATH}" fill="${color}" stroke="${color}" stroke-width="${STAR_STROKE}" stroke-linejoin="round"/>`;
