export async function day2() {
  const path = 'day-2/input.txt';
  const file = (await Bun.file(path).text()).trim();

  const colors: Record<string, number> = {
    r: 0,
    o: 1,
    y: 2,
    g: 3,
    b: 4,
    v: 5,
  };
  const amount = Object.keys(colors).length;

  const moves: number[] = file.split('').map((p: string) => colors[p]);

  let current: number = 0;
  let sum: number = 0;

  for (const move of moves) {
    // this shifting to decrease 1 and add 1 again, is because we want that the "distance" from the same number should be the total amount!
    // We shift it back, apply the module, and then shift it up again, so we can have a 6-1 range instead of a 5-0 range
    const distance = ((move - current + amount - 1) % amount) + 1;
    current = move;
    sum += distance;
  }

  console.log(sum);
}
