/**
 * Geometry of a day's link preview (its Open Graph image): a page-styled
 * frame with the day number next to a card that shows a capture of the
 * day's visualization. Shared by the image renderer and the capture script
 * (`scripts/capture-og.ts`), so the capture fills the card exactly.
 * No imports: the capture script loads this file directly with Node.
 */

/** Size of the image, the one Open Graph and Twitter cards recommend. */
export const PREVIEW = { width: 1200, height: 630 } as const;

export const PREVIEW_LAYOUT = {
  /** Height of the white bar with the site's name, like the site header. */
  header: 76,
  /** Space around the body, under the header. */
  padX: 48,
  padTop: 36,
  padBottom: 40,
  /** Width of the column with the day number, and the gap before the card. */
  aside: 290,
  gap: 40,
} as const;

/** The card's inner size in CSS pixels (its 1px border excluded): what the capture is taken at. */
export const CAPTURE = {
  width: PREVIEW.width - 2 * PREVIEW_LAYOUT.padX - PREVIEW_LAYOUT.aside - PREVIEW_LAYOUT.gap - 2,
  height: PREVIEW.height - PREVIEW_LAYOUT.header - PREVIEW_LAYOUT.padTop - PREVIEW_LAYOUT.padBottom - 2,
} as const;

/** Captures are saved at this pixel ratio, so they stay sharp when scaled. */
export const CAPTURE_SCALE = 2;
