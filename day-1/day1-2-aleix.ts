export async function day1_2() {
  const path = "day-1/input.txt";
  const file = await Bun.file(path).text();

  const frequencies: Map<number, number> = new Map();

  const allList: number[] = file.split("\n").map(Number);

  for (const num of allList) {
    const current = frequencies.get(num);
    if (!current) {
      frequencies.set(num, 1);
    } else {
      frequencies.set(num, current + 1);
    }
  }

  const arrayEntries = frequencies.entries().toArray().toSorted((a, b) => a[1] - b[1]).slice(0, 3).map(e => e[0]);
  const mult = arrayEntries.reduce((prev, curr) => prev * curr, 1);

  console.log(mult);
}
