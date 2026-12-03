/**
 * The ranking charts' tooltip: every `[data-tip]` inside a `[data-chart]`
 * shows its rows next to it on hover and keyboard focus. Each target's
 * `aria-label` carries the same values for screen readers.
 */
import type { Tip } from "./chart-colors";
import { onPageLoad } from "./page-lifecycle";

function render(box: HTMLElement, tip: Tip) {
  const title = document.createElement("strong");
  title.className = "tip-title";
  title.textContent = tip.title;
  const rows = tip.rows.map(({ color, value, label }) => {
    const row = document.createElement("span");
    row.className = "tip-row";
    const key = document.createElement("span");
    key.className = "tip-key";
    key.style.background = color;
    const v = document.createElement("b");
    v.textContent = value;
    const l = document.createElement("span");
    l.textContent = label;
    row.append(key, v, l);
    return row;
  });
  box.replaceChildren(title, ...rows);
}

onPageLoad((signal) => {
  for (const chart of document.querySelectorAll<HTMLElement>("[data-chart]")) {
    const box = document.createElement("div");
    box.className = "chart-tip";
    box.setAttribute("role", "tooltip");
    box.hidden = true;
    chart.append(box);

    // Beside the pointer (or the middle of a focused target), flipped to its left when it would leave the chart.
    const show = (target: Element, pointerX?: number) => {
      render(box, JSON.parse((target as HTMLElement).dataset.tip!) as Tip);
      box.hidden = false;
      const area = chart.getBoundingClientRect();
      const mark = target.getBoundingClientRect();
      const anchor = (pointerX ?? mark.left + mark.width / 2) - area.left;
      const left = anchor + 14 + box.offsetWidth > area.width ? anchor - 14 - box.offsetWidth : anchor + 14;
      const top = Math.min(Math.max(0, mark.top - area.top + mark.height / 2 - box.offsetHeight / 2), area.height - box.offsetHeight);
      box.style.left = `${Math.max(0, left)}px`;
      box.style.top = `${Math.max(0, top)}px`;
    };
    const hide = () => (box.hidden = true);

    for (const target of chart.querySelectorAll("[data-tip]")) {
      target.addEventListener("pointermove", (event) => show(target, (event as PointerEvent).clientX), { signal });
      target.addEventListener("focus", () => show(target), { signal });
      target.addEventListener("pointerleave", hide, { signal });
      target.addEventListener("blur", hide, { signal });
    }
  }
});
