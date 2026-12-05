// max presses of buttons, to check combinations
const PRESSES = 3;

export async function day5() {
  const buttons = parseButtons(await Bun.file('day-5/input.txt').text());

  // one level per press: every value of the level, through every button.
  let values = new Set([0]);
  for (let press = 0; press < PRESSES; press++) {
    values = new Set(
      [...values].flatMap(value => buttons.map(button => button(value)))
    );
  }

  console.log(values.values().reduce((acc, curr) => acc + curr, 0));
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
