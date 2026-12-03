export async function day1_alt2() {
  // Credits to Joel @Apolok99 (ported from Java)
  const path = 'day-1/input.txt';
  const lines = (await Bun.file(path).text()).split('\n');

  const counts = lines
    .filter((line) => line.trim() !== '')
    .reduce((map, line) => map.set(line, (map.get(line) ?? 0) + 1), new Map<string, number>());

  const topThree = counts
    .entries()
    .toArray()
    .toSorted((a, b) => b[1] - a[1])
    .slice(0, 3);

  const answer = topThree.reduce((product, [id]) => product * Number(id), 1);
  console.log(answer);
}
