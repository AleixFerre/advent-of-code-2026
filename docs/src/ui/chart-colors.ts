/**
 * Each member's colour in the ranking charts. A colour follows the member, by
 * their place in `TEAM`, never their rank, so it stays put as places change.
 *
 * The first three slots are validated together (CVD and normal-vision
 * separation on white, every pair): blue, orange, aqua. Orange and aqua are
 * under 3:1 on white, so every chart names its marks in a legend, and its
 * values are in the tooltips (on hover and keyboard focus) and their labels.
 */
import { TEAM, type Author } from "../domain/author";

const SERIES = ["#257de0", "#f47230", "#00b894"] as const;

/** The reference solution: a neutral ink, as it is measured against, not ranked. */
export const REFERENCE_COLOR = "#8f8aa3";

/** What ties a member's marks and legend entry together, for highlighting them: "aleix", "reference". */
export function seriesKey(author: Author): string {
  return author.reference ? "reference" : author.name.toLowerCase();
}

export function seriesColor(author: Author): string {
  if (author.reference) return REFERENCE_COLOR;
  return SERIES[TEAM.findIndex((member) => member.name === author.name)] ?? REFERENCE_COLOR;
}

/** One row of a chart tooltip: the value leads, the name follows, keyed by a short stroke of the colour. */
export interface TipRow {
  color: string;
  value: string;
  label: string;
}

/** What a chart's hover target shows, serialized into its `data-tip`. */
export interface Tip {
  title: string;
  rows: TipRow[];
}

export const tipData = (tip: Tip) => JSON.stringify(tip);
