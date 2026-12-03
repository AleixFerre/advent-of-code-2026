export async function day1_2_alt2() {
  // Credits to Joel @Apolok99 (ported from Java)
  const path = 'day-1/input.txt';
  const lines = (await Bun.file(path).text()).split('\n');

  const counts = lines
    .filter((line) => line.trim() !== '')
    .reduce((map, line) => map.set(line, (map.get(line) ?? 0) + 1), new Map<string, number>());

  const leastThree = counts
    .entries()
    .toArray()
    .toSorted((a, b) => a[1] - b[1])
    .slice(0, 3);

  const answer = leastThree.reduce((product, [id]) => product * Number(id), 1);
  console.log(answer);
}
