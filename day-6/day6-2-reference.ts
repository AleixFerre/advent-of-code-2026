// Reference solution
/**
 * Place the few lights that matter in a frame of our own, then find the one rotation/reflection
 * that carries that frame onto the anchors. Laying out all N² lights isn't needed:
 * - The corners are the only lights with two wires, the rest of the border has three, the inside
 *   four. So the border can be walked once around from a corner, numbering its lights.
 * - Walking prev → cur, a turn leads to a light that closes a square with prev (they share a
 *   neighbor besides cur); the light straight ahead shares none. So from an inner light, going
 *   straight reaches the border at a right angle: k steps in from a known border light.
 * - Lights 1, 2 and 3 are not in a line, so the offsets 1→2 and 1→3 match exactly one of the
 *   eight symmetries of the square; that symmetry, from light 1's anchor, places the target.
 * Past reading the manual it costs O(N) steps.
 */
export async function day6_2_reference() {
  const input = await Bun.file('day-6/input.txt').text();
  const { x, y } = solve(input, ANCHORS, TARGET_ID);
  console.log(`${x},${y}`);
}

export interface Point {
  x: number;
  y: number;
}

export interface Anchor {
  id: number;
  at: Point;
}

const ANCHORS: readonly Anchor[] = [
  { id: 1, at: { x: 47, y: 30 } },
  { id: 2, at: { x: 29, y: 59 } },
  { id: 3, at: { x: 56, y: 35 } },
];
const TARGET_ID = 2026;

/** A linear map (x, y) → (xx·x + xy·y, yx·x + yy·y). */
interface Symmetry {
  xx: number;
  xy: number;
  yx: number;
  yy: number;
}

/** The four rotations of the square, then the four reflections. */
const SYMMETRIES: readonly Symmetry[] = [
  { xx: 1, xy: 0, yx: 0, yy: 1 },
  { xx: 0, xy: -1, yx: 1, yy: 0 },
  { xx: -1, xy: 0, yx: 0, yy: -1 },
  { xx: 0, xy: 1, yx: -1, yy: 0 },
  { xx: -1, xy: 0, yx: 0, yy: 1 },
  { xx: 1, xy: 0, yx: 0, yy: -1 },
  { xx: 0, xy: 1, yx: 1, yy: 0 },
  { xx: 0, xy: -1, yx: -1, yy: 0 },
];

export function solve(manual: string, anchors: readonly Anchor[], targetId: number): Point {
  const wiring = readWiring(manual);
  const side = Math.round(Math.sqrt(wiring.count));
  const borderPlaces = walkBorder(wiring);
  const positionOf = (id: number): Point => locate(wiring, borderPlaces, side, wiring.indexOf(id));

  const [origin, ...others] = anchors.map(({ id, at }) => ({ at, placedAt: positionOf(id) }));
  const offset = (point: Point): Point => minus(point, origin.placedAt);
  const symmetry = SYMMETRIES.find((map) =>
    others.every(({ at, placedAt }) => equals(apply(map, offset(placedAt)), minus(at, origin.at))),
  );
  if (!symmetry) throw new Error('No rotation or reflection of the grid fits the anchors');
  return plus(origin.at, apply(symmetry, offset(positionOf(targetId))));
}

/** The wiring as a graph over dense indices 0..count-1. */
interface Wiring {
  count: number;
  indexOf: (id: number) => number;
  degree: Uint8Array;
  /** Four slots per light: a grid light has at most four wires. */
  neighbors: Int32Array;
}

const SLOTS = 4;

function readWiring(manual: string): Wiring {
  // Every ID takes at least one digit and one separator, which bounds the number of lights.
  const capacity = (manual.length >> 1) + 1;
  const degree = new Uint8Array(capacity);
  const neighbors = new Int32Array(capacity * SLOTS);

  // IDs are arbitrary, so each gets a dense index on sight, through an open-addressing table
  // (a Map would cost more than all the rest). IDs are positive: a 0 key is a free slot.
  const mask = (1 << (32 - Math.clz32(capacity * 2))) - 1;
  const keys = new Int32Array(mask + 1);
  const indices = new Int32Array(mask + 1);
  let count = 0;
  const indexOf = (id: number): number => {
    let slot = id & mask;
    while (keys[slot] !== 0 && keys[slot] !== id) slot = (slot + 1) & mask;
    if (keys[slot] === 0) {
      keys[slot] = id;
      indices[slot] = count++;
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
    if (code === DASH) head = indexOf(id);
    else connect(head, indexOf(id));
    id = 0;
  }
  return { count, indexOf, degree, neighbors };
}

const DIGIT_0 = 48;
const DIGIT_9 = 57;
const DASH = 45;
const NEWLINE = 10;

function isLinked({ degree, neighbors }: Wiring, a: number, b: number): boolean {
  for (let slot = a * SLOTS; slot < a * SLOTS + degree[a]; slot++) if (neighbors[slot] === b) return true;
  return false;
}

/**
 * Walks the border once around from a corner, clockwise in our frame: x grows along the first
 * side, then y. Returns each light's place along the border, or -1 for inner lights.
 */
function walkBorder(wiring: Wiring): Int32Array {
  const { degree, neighbors } = wiring;
  const borderPlaces = new Int32Array(wiring.count).fill(-1);
  const corner = degree.indexOf(2);
  let prev = corner;
  let cur = neighbors[corner * SLOTS];
  borderPlaces[corner] = 0;
  for (let place = 1; cur !== corner; place++) {
    borderPlaces[cur] = place;
    [prev, cur] = [cur, nextOnBorder(wiring, prev, cur)];
  }
  return borderPlaces;
}

/** After prev → cur along the border, the next light with fewer than four wires. */
function nextOnBorder({ degree, neighbors }: Wiring, prev: number, cur: number): number {
  for (let slot = cur * SLOTS; slot < cur * SLOTS + degree[cur]; slot++) {
    const light = neighbors[slot];
    if (light !== prev && degree[light] < SLOTS) return light;
  }
  throw new Error('The wiring is not a grid');
}

/** The cell of the light at a place along the border, as `walkBorder` numbers them. */
function borderCell(place: number, side: number): Point {
  const last = side - 1;
  const along = place % last;
  switch (Math.floor(place / last)) {
    case 0: return { x: along, y: 0 };
    case 1: return { x: last, y: along };
    case 2: return { x: last - along, y: last };
    default: return { x: 0, y: last - along };
  }
}

/** An inner light goes straight to the border, any way: it lands k cells inwards from where it arrives. */
function locate(wiring: Wiring, borderPlaces: Int32Array, side: number, light: number): Point {
  if (borderPlaces[light] >= 0) return borderCell(borderPlaces[light], side);

  let prev = light;
  let cur = wiring.neighbors[light * SLOTS];
  let steps = 1;
  while (borderPlaces[cur] < 0) {
    [prev, cur] = [cur, straightAhead(wiring, prev, cur)];
    steps++;
  }
  const arrival = borderCell(borderPlaces[cur], side);
  const last = side - 1;
  if (arrival.y === 0) return { x: arrival.x, y: steps };
  if (arrival.x === last) return { x: last - steps, y: arrival.y };
  if (arrival.y === last) return { x: arrival.x, y: last - steps };
  return { x: steps, y: arrival.y };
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

const minus = (p: Point, q: Point): Point => ({ x: p.x - q.x, y: p.y - q.y });
const plus = (p: Point, q: Point): Point => ({ x: p.x + q.x, y: p.y + q.y });
const equals = (p: Point, q: Point): boolean => p.x === q.x && p.y === q.y;
const apply = ({ xx, xy, yx, yy }: Symmetry, { x, y }: Point): Point => ({ x: xx * x + xy * y, y: yx * x + yy * y });
