import { defineDay } from "../../domain/day";

export default defineDay({
  title: "Lava Flows",
  previewFrame: 0.62,
  description:
    "Each location is at a point, an offset from another, or halfway between two. The map shows every location that can be worked out where it really is, as a faint ring, and fills it in once the code holds its point (an arrow from an offset's base, a dashed line between a between's two ends); the panel holds what the code holds. Aleix's and Arnau's dig down from SHOVEL recursively, the panel being their call stack: Aleix's tries each name's actions in order until one gives a point and keeps nothing, so a name used twice is resolved twice; Arnau's runs a between's second name first, stores every result as found, and gives (0,0) with MECORRO! for a name with no definition. The reference learns the \"at\" points while it reads, then wakes the rules waiting on each name it learns, bottom-up across the whole map, until SHOVEL is known. The \"Dead recipes first\" sample puts a dead definition first on SHOVEL's path, which the real input never does. Part 1 only; no one sent code for part 2.",
});
