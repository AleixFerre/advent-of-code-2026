// Reference solution

/** '?': a colour the scanner couldn't read, so the printer may put any colour there. */
const UNKNOWN = '?'.charCodeAt(0);
const CR = '\r'.charCodeAt(0);
/** Anything but the six colours, '?' and line breaks (a lone \r included). */
const STRAY = /[^roygbv?\r\n]|\r(?!\n)/;

/** Throws on a character that is neither a colour nor '?', naming it. */
function checkCharacters(text: string): void {
  const stray = STRAY.exec(text);
  if (stray) throw new Error(`Unexpected character ${JSON.stringify(stray[0])} at offset ${stray.index}`);
}

/*
 * The printer repeats its k instructions, so slot s prints positions s, s + k,
 * s + 2k… A barcode can be printed with k instructions exactly when, in every
 * slot, all the known colours agree. Trying k = 1, 2, … and stopping at the
 * first that fits gives the fewest instructions.
 *
 * A wrong k almost always shows on two neighbours of a slot, i and i + k, so
 * that cheap scan runs first and stops at the first clash. Only a k that
 * survives it gets the full check, because two colours of a slot can still
 * clash across a '?' between them ("r?b" with k = 1).
 *
 * The barcode is text[from, to): each line is read in place, without copying
 * it out of the file.
 */
function minInstructions(text: string, from: number, to: number): number {
  const length = to - from;
  for (let k = 1; k < length; k++) {
    if (!clashesWithNeighbour(text, from, to, k) && fitsEverySlot(text, from, to, k)) return k;
  }
  // k = length always fits: every slot prints a single position (and a blank line needs none).
  return length;
}

/** Whether two known colours exactly k apart differ. */
function clashesWithNeighbour(text: string, from: number, to: number, k: number): boolean {
  for (let i = from; i + k < to; i++) {
    const a = text.charCodeAt(i);
    const b = text.charCodeAt(i + k);
    if (a !== b && a !== UNKNOWN && b !== UNKNOWN) return true;
  }
  return false;
}

/** Whether every slot of a k-instruction loop has a single known colour (or none). */
function fitsEverySlot(text: string, from: number, to: number, k: number): boolean {
  const slots = new Uint16Array(k); // 0: no colour yet
  for (let i = from; i < to; i++) {
    const color = text.charCodeAt(i);
    if (color === UNKNOWN) continue;
    const slot = (i - from) % k;
    if (slots[slot] === 0) slots[slot] = color;
    else if (slots[slot] !== color) return false;
  }
  return true;
}

export async function day4_reference() {
  const text = await Bun.file('day-4/input.txt').text();
  checkCharacters(text);

  // One barcode per line. A blank line (a trailing newline, say) needs no instructions.
  let total = 0;
  for (let start = 0; start <= text.length; ) {
    let end = text.indexOf('\n', start);
    if (end === -1) end = text.length;
    const to = end > start && text.charCodeAt(end - 1) === CR ? end - 1 : end;
    total += minInstructions(text, start, to);
    start = end + 1;
  }

  console.log(total);
}
