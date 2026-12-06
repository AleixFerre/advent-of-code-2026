import { defineDay } from "../../domain/day";

export default defineDay({
  title: "Obscured Airfield",
  previewFrame: 0.6,
  description:
    "The lights are drawn where they really sit in the grid, and their wires appear as each file reads the manual. Then every solution goes its own way. Part 1: Aleix's peels the outer ring (every light with fewer than 4 wires) until one light is left, and Arnau's walks the diagonal from a corner, one inner corner per step. Part 2: Aleix's lays out its own grid from a corner, row by row, finds lights 1, 2, 3 and 2026 in it and finishes on paper, and Arnau's spreads a diamond-shaped search from 2026 that drops 8 candidate places at each reference light until only one survives. The reference never lays the grid out: it walks straight lines, telling straight ahead from a turn by whether the next light closes a square with the one behind (an L to the middle in part 1; a lap of the border and four rays to it in part 2, then the one symmetry of eight that fits).",
});
