/**
 * The client router (see `layouts/Layout.astro`) swaps pages without reloading,
 * so a bundled `<script>` runs once: the first time a page that has it loads.
 * `onPageLoad` runs `setup` on that page and on every page shown after it, with
 * a signal that aborts when the page is swapped out, to stop what it started
 * (animations, sound, listeners on `document` or `window`).
 */
export function onPageLoad(setup: (signal: AbortSignal) => void) {
  document.addEventListener("astro:page-load", () => {
    const page = new AbortController();
    document.addEventListener("astro:before-swap", () => page.abort(), { once: true });
    setup(page.signal);
  });
}
