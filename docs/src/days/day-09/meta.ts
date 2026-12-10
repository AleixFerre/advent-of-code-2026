import { defineDay } from "../../domain/day";

export default defineDay({
  title: "Peaceful Parlor",
  previewFrame: 0.7,
  description:
    "The board as read: obstructions hatched, surviving traces in ink, damaged tiles as dots. A damaged tile takes its shape in the accent the moment the code settles it, with the four sides it looked at marked: a stub for a side that links, a bar for one that blocks, a ring for one still unknown. Arnau's calls setCandidate on every tile in reading order and recurses depth first into every neighbour of each tile it settles, known or not (the thread on the board is its call stack, and some calls wrap to the next row or fall past the last one). Each look builds new arrays and each settle a fresh Object.values(Connections), and the work counters show what that costs. The reference pushes every damaged tile on a stack, pops from the bottom-right corner backwards, and pushes back only the neighbours still unknown. Both then add the print times in reading order. Part 1 only; no one sent code for part 2.",
});
