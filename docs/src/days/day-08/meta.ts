import { defineDay } from "../../domain/day";

export default defineDay({
  title: "Word Pass",
  description:
    "Part 1 lays the string out as a staircase: the seed on top, then row N holds the N letters step N appends, so the password is a window on the last rows. Aleix's and Joel's build it row by row, the slice each step copies lighting up and threading into the new row reversed (Aleix's slice, split, toReversed and join until start + length; Joel's StringBuilder substring, reverse and append until start + length - 1). Arnau's and the reference leave it empty and follow each password letter up the rows, jump by jump, to the seed (Arnau's float inverseTriangularNumber, the reference's square root and its exact corrections). Part 2 moves the window past letter 100,000,000,000,000, so positions go on a log scale, one column per password letter falling to the seed in a few jumps: Aleix's letraEn climbs with k++ from the first block before every jump (14 million times from the top), the others land on the block straight from a square root.",
});
