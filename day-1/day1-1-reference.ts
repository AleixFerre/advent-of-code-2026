// Reference solution

/** How many times each ID appears. IDs are separated by whitespace, so blank lines and \r can't sneak in. */
function countIds(text: string): Map<number, number> {
  const counts = new Map<number, number>();
  for (const token of text.match(/\S+/g) ?? []) {
    const id = Number(token);
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return counts;
}

/** Each ID with its count, most common first. */
function mostCommonFirst(counts: Map<number, number>): [id: number, count: number][] {
  return [...counts].sort(([, a], [, b]) => b - a);
}

function productOfIds(entries: [id: number, count: number][]): number {
  return entries.reduce((product, [id]) => product * id, 1);
}

export async function day1_reference() {
  const counts = countIds(await Bun.file('day-1/input.txt').text());
  const mostCommon = mostCommonFirst(counts).slice(0, 3);
  console.log(productOfIds(mostCommon));
}
