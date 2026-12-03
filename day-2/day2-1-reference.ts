// Reference solution

/** The waypoint colours, in the order they repeat. The robot starts on red, index 0. */
const COLOURS = 'roygbv';
/** Steps in a full lap of the colours. */
const LAP = COLOURS.length;

/** The program as colour indices. Whitespace is skipped; any other unknown character is an error. */
function parseProgram(text: string): number[] {
  const program: number[] = [];
  for (const letter of text) {
    const colour = COLOURS.indexOf(letter);
    if (colour !== -1) program.push(colour);
    else if (letter.trim() !== '') throw new Error(`Unknown colour "${letter}"`);
  }
  return program;
}

/** Steps from colour `from` to the next waypoint of colour `to`: 1 to 5, or a full lap for the same colour. */
function stepsBetween(from: number, to: number): number {
  return ((to - from + LAP - 1) % LAP) + 1;
}

export async function day2_reference() {
  const program = parseProgram(await Bun.file('day-2/input.txt').text());

  let position = 0;
  let total = 0;
  for (const colour of program) {
    total += stepsBetween(position, colour);
    position = colour;
  }

  console.log(total);
}
