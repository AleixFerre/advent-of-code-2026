export async function day2_2() {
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
  const totalColors = Object.keys(colors).length;

  const moves: number[] = file.split('').map((p: string) => colors[p]);

  const frequencies: Map<number, number> = new Map();

  // primer guardem un histograma de frequencies de cadascun
  for (const num of moves) {
    const current = frequencies.get(num);
    if (!current) {
      frequencies.set(num, 1);
    } else {
      frequencies.set(num, current + 1);
    }
  }

  // i anem omplint per prioritat fins que quedin 0 items a tots
  const indexAmount: [number, number][] = [];
  let currentPos = 0;

  while (currentPos !== -1) {
    const currentAmountHere = frequencies.get(currentPos);
    if (!currentAmountHere) {
      console.error("💀 this cannot happen, help! 💀"); // hehe
      break;
    }

    indexAmount.push([currentPos, currentAmountHere]);

    const nextPos = findNextOptimum(frequencies, currentPos, totalColors);
    frequencies.delete(currentPos);
    currentPos = nextPos;
  }

  let sum: number = 0;

  for (let i = 0; i < indexAmount.length; i++) {
    const [index, amount] = indexAmount[i];
    const next = indexAmount[i + 1];

    sum += amount * totalColors;

    if (next) {
      sum += ((next[0] - index + totalColors) % totalColors) - totalColors;
    }
  }

  console.log(sum);
}

function findNextOptimum(frequencies: Map<number, number>, currentPos: number, size: number): number {
  let distance = 5;

  while (distance > 0) {
    // Mirar a si existeix en aquella distancia
    const possible = (currentPos + distance) % size;
    if (frequencies.has(possible)) return possible;
    distance--;
  }

  return -1;
}
