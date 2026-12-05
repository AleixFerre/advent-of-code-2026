// Reference solution

/** '?': a colour the scanner couldn't read, so the printer may put any colour there. */
const UNKNOWN = '?'.charCodeAt(0);
/** Anything but the six colours, '?' and line breaks (a lone \r included). */
const STRAY = /[^roygbv?\r\n]|\r(?!\n)/;

/** The whole document is one barcode: every line break goes. */
function parseBarcode(text: string): string {
  const stray = STRAY.exec(text);
  if (stray) throw new Error(`Unexpected character ${JSON.stringify(stray[0])} at offset ${stray.index}`);
  return text.replace(/\r?\n/g, '');
}

/*
 * The printer repeats its k instructions, so slot s prints positions s, s + k,
 * s + 2k… A barcode can be printed with k instructions exactly when, in every
 * slot, all the known colours agree. Trying k = 1, 2, … and stopping at the
 * first that fits gives the fewest instructions.
 *
 * A wrong k almost always shows on two neighbours of a slot, i and i + k, so
 * that cheap scan runs first and stops at the first clash: a handful of reads,
 * where filling the k slots would take k known colours before any clash could
 * even show. Only a k that survives it gets the full check, because two colours
 * of a slot can still clash across a '?' between them ("r?b" with k = 1).
 */
function minInstructions(barcode: string): number {
  for (let k = 1; k < barcode.length; k++) {
    if (!clashesWithNeighbour(barcode, k) && fitsEverySlot(barcode, k)) return k;
  }
  // k = length always fits: every slot prints a single position.
  return barcode.length;
}

/** Whether two known colours exactly k apart differ. */
function clashesWithNeighbour(barcode: string, k: number): boolean {
  for (let i = 0; i + k < barcode.length; i++) {
    const a = barcode.charCodeAt(i);
    const b = barcode.charCodeAt(i + k);
    if (a !== b && a !== UNKNOWN && b !== UNKNOWN) return true;
  }
  return false;
}

/** Whether every slot of a k-instruction loop has a single known colour (or none). */
function fitsEverySlot(barcode: string, k: number): boolean {
  const slots = new Uint16Array(k); // 0: no colour yet
  for (let i = 0; i < barcode.length; i++) {
    const color = barcode.charCodeAt(i);
    if (color === UNKNOWN) continue;
    const slot = i % k;
    if (slots[slot] === 0) slots[slot] = color;
    else if (slots[slot] !== color) return false;
  }
  return true;
}

export async function day4_2_reference() {
  const barcode = parseBarcode(await Bun.file('day-4/input.txt').text());
  console.log(minInstructions(barcode));
}
