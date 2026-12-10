export async function day8_2() {
  const path = 'day-8/input.txt';
  const lines = (await Bun.file(path).text())
    .split('\n')
    .map(l => l.split(': ')[1]);

  const seed = lines[0];
  const start = Number(lines[1]) + 100000000000000;
  const length = Number(lines[2]);
  const n = seed.length;

  let password = '';
  for (let p = start; p < start + length; p++) {
    password += letraEn(p, n, seed);
  }

  console.log(password);
}

// dónde termina el bloque k (el bloque 0 es la semilla)
function fin(k: number, n: number) {
  return n + (k * (k + 1)) / 2;
}

// qué letra hay en la posición p (empezando en 1)
function letraEn(p: number, n: number, seed: string) {
  while (p > n) {
    // buscar el bloque k tal que fin(k - 1) < p <= fin(k)
    let k = 1;
    while (fin(k, n) < p) k++;

    const j = p - fin(k - 1, n); // qué letra del bloque es
    const q = 2 * k - j; // de qué posición se copió
    p = q;
  }
  return seed[p - 1];
}
