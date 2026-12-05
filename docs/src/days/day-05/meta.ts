import { defineDay } from "../../domain/day";

export default defineDay({
  title: "Rhythmic Factory",
  previewFrame: 0.55,
  description:
    "The microwave's display shows the value being pressed, and its keypad runs it through every button in input order: each row shows what the screen would read and what the code does with it. On the right, every value the screen can show is a cell, filled as the solution stores it. Aleix's part 1 rebuilds its Set every press (older values are ghosts), Arnau's flags each number explored, Joel's re-presses what a level reaches again. Part 2 is the same breadth-first search for all four, up to 9,999, with each file's own checks.",
});
