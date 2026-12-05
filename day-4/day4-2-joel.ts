export async function day4_2_alt2() {
  // Credits to Joel @Apolok99 (ported from Java)
  const inputPath = 'day-4/input.txt';

  try {
    const minInstructions = await solveUnifiedBarcode(inputPath);
    console.log('Minimum instructions required: ' + minInstructions);
  } catch (e) {
    // Only `catch (IOException e)`: anything else propagates.
    if (!isIOException(e)) throw e;
    console.error('Error reading the file: ' + (e as Error).message);
  }
}

/**
 * Reads the file, removes all whitespace to create one long barcode,
 * and finds the shortest possible instruction sequence.
 *
 * @param path Path to the input file.
 * @return The number of the shortest possible instruction sequence.
 * @throws IOException If an I/O error occurs.
 */
async function solveUnifiedBarcode(path: string): Promise<number> {
  // `StringBuilder`: a char array appended to, joined back by toString().
  const unifiedBarcode: string[] = [];

  // `Files.newBufferedReader(path)` read one char at a time.
  const reader = await Bun.file(path).text();
  for (let i = 0; i < reader.length; i++) {
    const unicodeChar = reader.charCodeAt(i);
    const character = String.fromCharCode(unicodeChar); // (char) unicodeChar
    if (!isJavaWhitespace(unicodeChar)) {
      unifiedBarcode.push(character);
    }
  }

  const barcode = unifiedBarcode.join('');
  if (barcode.length === 0) return 0;

  // Pre-process only the non '?' characters.
  // Prevents from looping over thousands of '?' in every iteration.
  const barcodeLength = barcode.length;
  const knownIndices = new Int32Array(barcodeLength);
  const knownValues = new Uint16Array(barcodeLength);
  let knownCount = 0;

  for (let charIndex = 0; charIndex < barcodeLength; charIndex++) {
    const currentChar = barcode.charCodeAt(charIndex); // charAt(charIndex), a char
    if (currentChar !== QUESTION) {
      knownIndices[knownCount] = charIndex;
      knownValues[knownCount] = currentChar;
      knownCount++;
    }
  }

  // Track constraints for the current patternLength
  const patternTracker = new Uint16Array(barcodeLength);

  for (let patternLength = 1; patternLength <= barcodeLength; patternLength++) {
    if (isPossible(patternLength, knownIndices, knownValues, knownCount, patternTracker)) {
      return patternLength;
    }
  }

  return barcodeLength;
}

/**
 * Checks if a repeating sequence of length patternLength can satisfy all known color constraints.
 *
 * @param patternLength The candidate instruction length.
 * @param indices The original positions of non '?' characters.
 * @param values The colors of the non '?' characters.
 * @param count Total number of known characters.
 * @param patternTracker A reusable array to track which color is assigned to pattern.
 * @return true if no conflicts are found for length patternLength, false otherwise.
 */
function isPossible(patternLength: number, indices: Int32Array, values: Uint16Array, count: number, patternTracker: Uint16Array): boolean {

  // Track which indices are modified so they can be restarted.
  const modifiedInThisRound: number[] = []; // List<Integer>: Java boxes each index, JS can't

  let conflictNotFound = true;

  for (let i = 0; i < count; i++) {
    const originalPos = indices[i];
    const color = values[i];
    const patternIdx = originalPos % patternLength;

    if (patternTracker[patternIdx] !== 0 && patternTracker[patternIdx] !== color) {
      conflictNotFound = false;
      break;
    }

    if (patternTracker[patternIdx] === 0) {
      patternTracker[patternIdx] = color;
      modifiedInThisRound.push(patternIdx);
    }
  }

  // Reset only the parts of patternTracker we actually changed.
  for (const idx of modifiedInThisRound) {
    patternTracker[idx] = 0;
  }

  return conflictNotFound;
}

/** The char literal '?'. */
const QUESTION = '?'.charCodeAt(0);

/** `Character.isWhitespace(char)`: Unicode space separators except the no-break ones, plus \t \n \u000B \f \r and \u001C–\u001F. */
function isJavaWhitespace(c: number): boolean {
  if ((c >= 0x09 && c <= 0x0d) || (c >= 0x1c && c <= 0x1f) || c === 0x20) return true;
  if (c < 0x80) return false;
  if (c === 0x00a0 || c === 0x2007 || c === 0x202f) return false;
  return /[\p{Zs}\p{Zl}\p{Zp}]/u.test(String.fromCharCode(c));
}

/** A failed read (Bun's errors carry a code like ENOENT), Java's `IOException`. */
function isIOException(e: unknown): boolean {
  return typeof (e as { code?: unknown } | null)?.code === 'string';
}
