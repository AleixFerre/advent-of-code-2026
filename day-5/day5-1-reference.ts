// Reference solution
/**
 * Every button is a function of the displayed value alone, so the numbers
 * reachable in at most three presses are a breadth-first search from 0, three
 * levels deep. Only a number seen for the first time needs pressing again:
 * whatever an already seen number leads to was found from its first sighting,
 * at the same depth or earlier.
 */
const PRESSES = 3;

export async function day5_reference() {
  const buttons = parseButtons(await Bun.file('day-5/input.txt').text());
  console.log(sumReachable(buttons, PRESSES));
}

type Button = (value: number) => number;

/** The sum of every distinct number reachable from 0 in at most `presses` presses. */
function sumReachable(buttons: Button[], presses: number) {
  const seen = new Set([0]);
  let sum = 0;
  let frontier = [0];
  for (let press = 0; press < presses && frontier.length > 0; press++) {
    const next: number[] = [];
    for (const value of frontier) {
      for (const button of buttons) {
        const result = button(value);
        if (seen.has(result)) continue;
        seen.add(result);
        sum += result;
        next.push(result);
      }
    }
    frontier = next;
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
    return (value) => Math.floor(value / divisor);
  }
  if ((match = /^(\d+)->(\d+)$/.exec(label))) return replace(match[1], match[2]);
  if (label === 'oct') return octalDigits;
  if (label === 'bksp') return (value) => Math.floor(value / 10);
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
    for (let place = 1; value > 0; place *= 10, value = Math.floor(value / 10)) {
      const digit = value % 10;
      result += (digit === a ? b : digit) * place;
    }
    return result;
  };
}

/** `[oct]`: the base-8 digits of the value, read as a decimal number. */
function octalDigits(value: number) {
  let result = 0;
  for (let place = 1; value > 0; place *= 10, value = Math.floor(value / 8)) result += (value % 8) * place;
  return result;
}
