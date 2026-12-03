/**
 * Light or dark colours for the whole site. The choice is System (follow the
 * OS, the default), Light or Dark, kept in `localStorage`. It is applied as two
 * attributes on `<html>`:
 * - `data-theme`: the theme in use, "light" or "dark", that the palette in
 *   `layouts/Layout.astro` switches on;
 * - `data-theme-choice`: what was chosen, for the switch's pressed button.
 *
 * An inline script in the layout's `<head>` sets both before the first paint
 * (it can't import this module, so it repeats `resolve`). Canvases read the
 * palette when they start, so a change of theme fires `themechange` on
 * `document` to let them redraw.
 */
export type ThemeChoice = "system" | "light" | "dark";
export type Theme = "light" | "dark";

const KEY = "theme";
const systemDark = matchMedia("(prefers-color-scheme: dark)");

export function getChoice(): ThemeChoice {
  try {
    const saved = localStorage.getItem(KEY);
    return saved === "light" || saved === "dark" ? saved : "system";
  } catch {
    return "system";
  }
}

export function setChoice(choice: ThemeChoice) {
  try {
    if (choice === "system") localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, choice);
  } catch {
    // Storage may be blocked: the choice still applies to this page.
  }
  applyTheme(choice);
}

const resolve = (choice: ThemeChoice): Theme =>
  choice === "system" ? (systemDark.matches ? "dark" : "light") : choice;

/** Sets the `<html>` attributes for `choice`, and fires `themechange` if the colours change. */
export function applyTheme(choice = getChoice()) {
  const root = document.documentElement;
  const theme = resolve(choice);
  const changed = root.dataset.theme !== theme;
  root.dataset.theme = theme;
  root.dataset.themeChoice = choice;
  if (changed) document.dispatchEvent(new Event("themechange"));
}

// With System chosen, follow the OS as it switches.
systemDark.addEventListener("change", () => applyTheme());
