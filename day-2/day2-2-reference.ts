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

/*
 * No need to simulate the greedy robot. A full lap (6 steps) is the longest
 * move, so it uses up its own colour before leaving it, and then steps back to
 * the colour just behind (5), or the one behind that (4)... It never comes back
 * to a colour it left, so it walks the colours present backwards from red:
 * r, v, b, g, y, o.
 *
 * Every move is a full lap except the jumps between colours, and each jump
 * falls short of a lap by exactly the colours it goes back over. All together
 * they go back from red to the lowest colour after it in the program,
 * `lowest`: that is 6 - lowest steps short in total (none if red is all there is).
 */
export async function day2_2_reference() {
  const program = parseProgram(await Bun.file('day-2/input.txt').text());

  let lowest = LAP;
  for (const colour of program) {
    if (colour !== 0 && colour < lowest) lowest = colour;
  }

  console.log(program.length * LAP - (LAP - lowest));
}
