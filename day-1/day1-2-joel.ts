export async function day1_2_alt2() {
  // Credits to Joel @Apolok99 (ported from Java)
  const filePath = 'day-1/input.txt';

  try {
    const bottom3 = await findLeastThreeIds(filePath);

    // Java `long` becomes a JS number: three IDs multiplied stay far below 2^53.
    const IdsMultiplied = bottom3
      .map((entry) => Number(entry[0])) // mapToLong(Long.parseLong(entry.getKey()))
      .reduce((a, b) => a * b, 1);

    console.log('The 3 least frequently occurring IDs multiplied: ' + IdsMultiplied);

  } catch (e) {
    // Only `catch (IOException e)`: anything else propagates.
    if (!isIOException(e)) throw e;
    console.error('Error reading the file: ' + (e as Error).message);
  }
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

/** A failed read (Bun's errors carry a code like ENOENT), Java's `IOException`. */
function isIOException(e: unknown): boolean {
  return typeof (e as { code?: unknown } | null)?.code === 'string';
}
