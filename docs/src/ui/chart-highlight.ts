/**
 * The ranking charts' legends: hovering or focusing an entry fades every mark
 * (and legend entry) of the other series in that chart, so one member's line
 * or dots stand out. Entries and marks are tied by their `data-series`.
 */
import { onPageLoad } from "./page-lifecycle";

onPageLoad((signal) => {
  for (const chart of document.querySelectorAll<HTMLElement>("[data-chart]")) {
    const marks = [...chart.querySelectorAll<HTMLElement | SVGElement>("[data-series]")];
    const highlight = (series?: string) => {
      for (const mark of marks) mark.classList.toggle("faded", series !== undefined && mark.dataset.series !== series);
    };

    for (const entry of chart.querySelectorAll<HTMLElement>(".legend [data-series]")) {
      const on = () => highlight(entry.dataset.series);
      const off = () => highlight();
      entry.addEventListener("pointerenter", on, { signal });
      entry.addEventListener("focus", on, { signal });
      entry.addEventListener("pointerleave", off, { signal });
      entry.addEventListener("blur", off, { signal });
    }
  }
});
