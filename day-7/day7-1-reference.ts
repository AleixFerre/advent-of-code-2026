// Reference solution
/**
 * Most lines are noise: a name can be defined several times, by rules that lean on
 * names nobody defines or that loop back on each other, and a rule may use names
 * defined further down. Chasing SHOVEL's rule top-down would have to backtrack over
 * those dead ends and guard against cycles.
 *
 * So work bottom-up instead: every "is at" location is known from the start, and each
 * time a location becomes known it wakes the rules waiting on it. A rule fires once all
 * its inputs are known. Dead-end rules never fire, cycles never start, line order is
 * irrelevant, and each rule is woken at most twice: linear in the number of lines.
 *
 * What's left is reading the lines, so they are read in place, and short names are
 * packed into numbers, which hash far faster than strings cut out of the input.
 */
export async function day7_reference() {
  const input = await Bun.file('day-7/input.txt').text();
  const { x, y } = locate('SHOVEL', input);
  console.log(`${x},${y}`);
}

interface Point {
  x: number;
  y: number;
}

/** A name packed into a number in base 27, or the name itself when too long to pack exactly. */
type Name = number | string;

/** A location defined relative to others: it waits until they are known. */
type Rule =
  | { target: Name; kind: 'offset'; from: Name; dx: number; dy: number }
  | { target: Name; kind: 'between'; first: Name; second: Name };

function locate(goal: string, input: string): Point {
  const known = new Map<Name, Point>();
  const waitingOn = new Map<Name, Rule[]>();
  const newlyKnown: Name[] = [];

  const learn = (name: Name, point: Point) => {
    if (known.has(name)) return;
    known.set(name, point);
    newlyKnown.push(name);
  };
  const wait = (rule: Rule, on: Name) => waitingOn.getOrInsertComputed(on, () => []).push(rule);

  const cursor = new Cursor(input);
  while (!cursor.done) {
    const target = cursor.name();
    cursor.skip(' is '.length);
    if (cursor.startsWith('at ')) {
      cursor.skip('at '.length);
      learn(target, cursor.point());
    } else if (cursor.startsWith('between ')) {
      cursor.skip('between '.length);
      const first = cursor.name();
      cursor.skip(' and '.length);
      const rule: Rule = { target, kind: 'between', first, second: cursor.name() };
      wait(rule, rule.first);
      wait(rule, rule.second);
    } else {
      const { x: dx, y: dy } = cursor.point();
      cursor.skip(' from '.length);
      const rule: Rule = { target, kind: 'offset', from: cursor.name(), dx, dy };
      wait(rule, rule.from);
    }
    cursor.skip('\n'.length);
  }

  const goalName = new Cursor(goal).name();
  for (let i = 0; i < newlyKnown.length && !known.has(goalName); i++) {
    for (const rule of waitingOn.get(newlyKnown[i]) ?? []) {
      const point = apply(rule, known);
      if (point) learn(rule.target, point);
    }
  }

  const point = known.get(goalName);
  if (!point) throw new Error(`${goal} cannot be located`);
  return point;
}

/** Where the rule puts its target, or undefined while one of its inputs is unknown. */
function apply(rule: Rule, known: Map<Name, Point>): Point | undefined {
  if (rule.kind === 'offset') {
    const base = known.get(rule.from);
    return base && { x: base.x + rule.dx, y: base.y + rule.dy };
  }
  const first = known.get(rule.first);
  const second = known.get(rule.second);
  // Halfway may land on a half: numbers keep it exact rather than rounding.
  return first && second && { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 };
}

/** 27^11 < 2^53: up to 11 letters, a base-27 number holds a name exactly. */
const MAX_PACKED_LETTERS = 11;
const A = 'A'.charCodeAt(0);
const Z = 'Z'.charCodeAt(0);
const ZERO = '0'.charCodeAt(0);
const NINE = '9'.charCodeAt(0);
const MINUS = '-'.charCodeAt(0);
const PLUS = '+'.charCodeAt(0);

/** Reads the instructions in place, without cutting lines or words out of the input. */
class Cursor {
  private at = 0;

  constructor(private readonly text: string) {}

  get done(): boolean {
    return this.at >= this.text.length;
  }

  skip(count: number) {
    this.at += count;
  }

  startsWith(word: string): boolean {
    return this.text.startsWith(word, this.at);
  }

  /** A = 1 … Z = 26, so no letter is a zero digit and "A" and "AA" stay apart. */
  name(): Name {
    const start = this.at;
    let packed = 0;
    for (let code = this.code(); code >= A && code <= Z; code = this.code()) {
      packed = packed * 27 + code - A + 1;
      this.at++;
    }
    return this.at - start <= MAX_PACKED_LETTERS ? packed : this.text.slice(start, this.at);
  }

  /** "123,456" or "-2,+8". */
  point(): Point {
    const x = this.number();
    this.skip(','.length);
    return { x, y: this.number() };
  }

  private number(): number {
    const sign = this.code() === MINUS ? -1 : 1;
    if (this.code() === MINUS || this.code() === PLUS) this.at++;
    let value = 0;
    for (let code = this.code(); code >= ZERO && code <= NINE; code = this.code()) {
      value = value * 10 + code - ZERO;
      this.at++;
    }
    return sign * value;
  }

  private code(): number {
    return this.text.charCodeAt(this.at);
  }
}
