export async function day8() {
  const path = 'day-8/input.txt';
  const lines = (await Bun.file(path).text())
    .split('\n')
    .map(l => l.split(': ')[1]);

  const seed = lines[0];
  const start = Number(lines[1]);
  const length = Number(lines[2]);

  let final = seed;
  const finalLength = start + length;
  let i = 1;
  while (final.length < finalLength) {
    const appended = final
      .slice(i - 1, i + i - 1)
      .split('')
      .toReversed()
      .join('');
    final += appended;
    i++;
  }

  console.log(final.slice(start - 1, start + length - 1));
}
