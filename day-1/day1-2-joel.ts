export async function day1_2_alt2() {
  // Credits to Joel @Apolok99 (ported from Java)
  const leastThree = await findLeastThreeIds('day-1/input.txt');
  // His method stops at the three entries: the product the puzzle asks for is the caller's.
  console.log(leastThree.reduce((product, [id]) => product * Number(id), 1));
}

/*
 * Port of `day1-2-joel.java`, step for step:
 * - `Files.lines` splits on \n, \r or \r\n;
 * - `groupingBy(Function.identity(), Collectors.counting())` counts each line
 *   into a hash map. A `Map` stands in for Java's `HashMap`: tied counts come
 *   out in first-seen order instead of hash order (only the order of ties in
 *   the list differs, never the product);
 * - `sorted(...)` is a stable sort of one buffer of the entries, then `limit(3)`
 *   and `collect(Collectors.toList())`.
 */
async function findLeastThreeIds(filePath: string): Promise<[string, number][]> {
  const lines = (await Bun.file(filePath).text()).split(/\r\n|\r|\n/);

  const counts = new Map<string, number>();
  for (const line of lines.filter((line) => line.trim() !== '')) {
    counts.set(line, (counts.get(line) ?? 0) + 1);
  }

  return [...counts.entries()]
    .sort((a, b) => a[1] - b[1])
    .slice(0, 3);
}
