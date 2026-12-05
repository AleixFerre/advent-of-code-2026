// Reference solution
/**
 * The screen shows at most four digits, so there are only 10,000 values, and
 * a button that would go past 9,999 does nothing: pressing it is a loop back
 * to the same value, which adds nothing new. Every reachable number is then
 * found by a breadth-first search from 0 over those 10,000 values, with each
 * one pressed through every button exactly once. The seen values and the
 * queue fit in two typed arrays, and the buttons work on the digits with
 * integer arithmetic, never through strings.
 */
const LIMIT = 10_000;

export async function day5_2_reference() {
  const buttons = parseButtons(await Bun.file('day-5/input.txt').text());
  console.log(sumReachable(buttons));
}

/** What a button turns the displayed value into. Values here stay far below 2^31, so `| 0` is a safe floor. */
type Button = (value: number) => number;

/** The sum of every distinct value below `LIMIT` reachable from 0. */
function sumReachable(buttons: Button[]) {
  const seen = new Uint8Array(LIMIT);
  const queue = new Uint16Array(LIMIT);
  let tail = 0;
  let sum = 0;
  seen[0] = 1;
  queue[tail++] = 0;
  for (let head = 0; head < tail; head++) {
    const value = queue[head];
    for (const button of buttons) {
      const next = button(value);
      if (next >= LIMIT || seen[next]) continue;
      seen[next] = 1;
      sum += next;
      queue[tail++] = next;
    }
  }
  return sum;
}

/** The buttons, in input order: `[A]`, `[*A]`, `[/A]`, `[A->B]`, `[oct]` and `[bksp]`. */
function parseButtons(input: string) {
  return input.trim().split(/\s+/).map(parseButton);
}

function parseButton(token: string): Button {
  const label = /^\[(.+)\]$/.exec(token)?.[1];
  if (label === undefined) throw new Error(`Not a button: ${token}`);
  let match: RegExpExecArray | null;
  if ((match = /^(\d+)$/.exec(label))) return append(match[1]);
  if ((match = /^\*(\d+)$/.exec(label))) {
    const factor = Number(match[1]);
    return (value) => value * factor;
  }
  if ((match = /^\/(\d+)$/.exec(label))) {
    const divisor = Number(match[1]);
    return (value) => (value / divisor) | 0;
  }
  if ((match = /^(\d+)->(\d+)$/.exec(label))) return replace(match[1], match[2]);
  if (label === 'oct') return octalDigits;
  if (label === 'bksp') return (value) => (value / 10) | 0;
  throw new Error(`Unknown button: ${token}`);
}

/** `[A]`: appending A's digits is a shift by as many places, and 0 is replaced. */
function append(digits: string): Button {
  const tail = Number(digits);
  const shift = 10 ** digits.length;
  return (value) => (value === 0 ? tail : value * shift + tail);
}

/** `[A->B]`: digit by digit when both are one digit, on the text otherwise. */
function replace(from: string, to: string): Button {
  if (from.length > 1 || to.length > 1) return (value) => Number(String(value).replaceAll(from, to));
  const a = Number(from);
  const b = Number(to);
  return (value) => {
    if (value === 0) return a === 0 ? b : 0;
    let result = 0;
    for (let place = 1; value > 0; place *= 10, value = (value / 10) | 0) {
      const digit = value % 10;
      result += (digit === a ? b : digit) * place;
    }
    return result;
  };
}

/** `[oct]`: the base-8 digits of the value (three bits each), read as a decimal number. */
function octalDigits(value: number) {
  let result = 0;
  for (let place = 1; value > 0; place *= 10, value >>= 3) result += (value & 7) * place;
  return result;
}
