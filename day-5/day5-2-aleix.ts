// values from here up must not count
const LIMIT = 10000;

export async function day5_2() {
  const buttons = parseButtons(await Bun.file('day-5/input.txt').text());

  // Set stores only the valid combinations reached
  const reachable = new Set([0]);
  const queue = [0];
  for (const value of queue) {
    for (const button of buttons) {
      const next = button(value);
      if (next < LIMIT && !reachable.has(next)) {
        reachable.add(next);
        queue.push(next);
      }
    }
  }

  console.log(reachable.values().reduce((acc, curr) => acc + curr, 0));
}

type Button = (value: number) => number;

function parseButtons(input: string) {
  return input.split(' ').map(token => parseButton(token.slice(1, -1)));
}

function parseButton(label: string): Button {
  if (/^\d$/.test(label)) {
    // typing a digit shifts the value one place left: 12 then 3 is 123.
    const digit = Number(label);
    return value => value * 10 + digit;
  }
  if (label.startsWith('*')) {
    const factor = Number(label.slice(1));
    return value => value * factor;
  }
  if (label.startsWith('/')) {
    const divisor = Number(label.slice(1));
    return value => Math.floor(value / divisor);
  }
  if (label.includes('->')) {
    const [from, to] = label.split('->');
    return value => Number(String(value).replaceAll(from, to));
  }
  if (label === 'oct') {
    return value => Number(value.toString(8));
  }
  if (label === 'bksp') {
    // dropping the last digit; a single digit leaves 0.
    return value => Math.floor(value / 10);
  }
  throw new Error(`Unsupported button: ${label}`);
}
