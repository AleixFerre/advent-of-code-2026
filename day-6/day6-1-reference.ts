// Reference solution
/**
 * The manual is a square grid with its labels scrambled, so the geometry has to come from the
 * wiring alone, and two facts are enough:
 * - The corners are the only lights with two wires, the rest of the border has three, the inside four.
 * - Walking prev → cur, a turn leads to a light that closes a square with prev (they share a
 *   neighbor besides cur); the light straight ahead shares none.
 * So from a corner, walk (N-1)/2 lights straight along the border, turn inwards (the only
 * neighbor with four wires) and go (N-1)/2 lights straight again: that's the middle. Past
 * reading the manual it costs O(N) steps, not a pass over the N² lights.
 */
export async function day6_reference() {
  const input = await Bun.file('day-6/input.txt').text();
  console.log(solve(input));
}

export function solve(manual: string): number {
  const wiring = readWiring(manual);
  const half = (Math.round(Math.sqrt(wiring.count)) - 1) / 2;

  const corner = wiring.degree.indexOf(2);
  const borderMiddle = walkStraight(wiring, corner, wiring.neighbors[corner * SLOTS], half);
  const inwards = neighborWithDegree(wiring, borderMiddle, SLOTS);
  return wiring.idAt[walkStraight(wiring, borderMiddle, inwards, half)];
}

/** The wiring as a graph over dense indices 0..count-1, with each light's ID. */
interface Wiring {
  count: number;
  idAt: Int32Array;
  degree: Uint8Array;
  /** Four slots per light: a grid light has at most four wires. */
  neighbors: Int32Array;
}

const SLOTS = 4;

function readWiring(manual: string): Wiring {
  // Every ID takes at least one digit and one separator, which bounds the number of lights.
  const capacity = (manual.length >> 1) + 1;
  const idAt = new Int32Array(capacity);
  const degree = new Uint8Array(capacity);
  const neighbors = new Int32Array(capacity * SLOTS);

  // IDs are arbitrary, so each gets a dense index on sight, through an open-addressing table
  // (a Map would cost more than all the rest). IDs are positive: a 0 key is a free slot.
  const mask = (1 << (32 - Math.clz32(capacity * 2))) - 1;
  const keys = new Int32Array(mask + 1);
  const indices = new Int32Array(mask + 1);
  let count = 0;
  const indexFor = (id: number): number => {
    let slot = id & mask;
    while (keys[slot] !== 0 && keys[slot] !== id) slot = (slot + 1) & mask;
    if (keys[slot] === 0) {
      keys[slot] = id;
      indices[slot] = count;
      idAt[count++] = id;
    }
    return indices[slot];
  };

  const connect = (a: number, b: number) => {
    // A wire may be listed from both ends: count it once.
    for (let slot = a * SLOTS; slot < a * SLOTS + degree[a]; slot++) if (neighbors[slot] === b) return;
    neighbors[a * SLOTS + degree[a]++] = b;
    neighbors[b * SLOTS + degree[b]++] = a;
  };

  let head = 0;
  let id = 0;
  for (let i = 0; i <= manual.length; i++) {
    const code = i < manual.length ? manual.charCodeAt(i) : NEWLINE;
    if (code >= DIGIT_0 && code <= DIGIT_9) {
      id = id * 10 + code - DIGIT_0;
      continue;
    }
    if (code === DASH) head = indexFor(id);
    else connect(head, indexFor(id));
    id = 0;
  }
  return { count, idAt, degree, neighbors };
}

const DIGIT_0 = 48;
const DIGIT_9 = 57;
const DASH = 45;
const NEWLINE = 10;

function isLinked({ degree, neighbors }: Wiring, a: number, b: number): boolean {
  for (let slot = a * SLOTS; slot < a * SLOTS + degree[a]; slot++) if (neighbors[slot] === b) return true;
  return false;
}

/** The light `steps` wires away from `from`, going straight through `first`. */
function walkStraight(wiring: Wiring, from: number, first: number, steps: number): number {
  let prev = from;
  let cur = first;
  for (let step = 1; step < steps; step++) [prev, cur] = [cur, straightAhead(wiring, prev, cur)];
  return cur;
}

function straightAhead(wiring: Wiring, prev: number, cur: number): number {
  const { degree, neighbors } = wiring;
  const closesSquareWithPrev = (light: number): boolean => {
    for (let slot = light * SLOTS; slot < light * SLOTS + degree[light]; slot++) {
      const corner = neighbors[slot];
      if (corner !== cur && isLinked(wiring, corner, prev)) return true;
    }
    return false;
  };
  for (let slot = cur * SLOTS; slot < cur * SLOTS + degree[cur]; slot++) {
    const light = neighbors[slot];
    if (light !== prev && !closesSquareWithPrev(light)) return light;
  }
  throw new Error('The wiring is not a grid');
}

function neighborWithDegree({ degree, neighbors }: Wiring, light: number, wanted: number): number {
  for (let slot = light * SLOTS; slot < light * SLOTS + degree[light]; slot++) {
    if (degree[neighbors[slot]] === wanted) return neighbors[slot];
  }
  throw new Error('The wiring is not a grid');
}
