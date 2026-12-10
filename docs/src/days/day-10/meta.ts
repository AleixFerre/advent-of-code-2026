import { defineDay } from "../../domain/day";

export default defineDay({
  title: "Icy Expanse",
  previewFrame: 0.55,
  description:
    "Each region is drawn as the input draws it, a row of mazes with a robot in the top-left corner and a shelter in the bottom-right one, with every region's count in a strip above it. Part 1: Arnau's cuts the region at its all-wall columns and floods each maze from the shelter, writing the step into every cell it reaches, until the robot's cell is numbered; the cells farther away stay blank. The reference floods each area from its robot with a stack, then runs a full BFS from the robot over the whole area and hands the shelter's distance to the Hungarian algorithm. Part 2 sends every move to all of a region's robots at once. Arnau's numbers every cell with its distance to the shelter, then runs an A* over the robots' positions with the farthest robot's distance as its estimate: the first candidates show each direction and what happens to it, then the search is swept, the cells shaded by how many dequeued candidates had a robot there and a chart of the costs dequeued, thousands of them tied below the answer. The reference turns each area into a machine, adds lower bounds from every machine and every pair of machines, and its A* reaches the answer in a few dozen pops.",
});
