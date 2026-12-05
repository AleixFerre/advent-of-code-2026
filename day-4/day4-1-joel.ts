export async function day4_alt2() {
  // Credits to Joel @Apolok99 (ported from Java)
  const inputPath = 'day-4/input.txt';

  try {
    const totalInstructions = await calculateTotalInstructions(inputPath);
    console.log('Total instructions required: ' + totalInstructions);
  } catch (e) {
    // Only `catch (IOException e)`: anything else propagates.
    if (!isIOException(e)) throw e;
    console.error('Error reading the file: ' + (e as Error).message);
  }
}

/**
 * Reads the file and processes each line to sum the minimum instructions.
 *
 * @param path Path to the input file.
 * @return The total sum of instruction lengths for all barcodes.
 * @throws IOException If an I/O error occurs.
 */
async function calculateTotalInstructions(path: string): Promise<number> {
  const lines = filesLines(await Bun.file(path).text());
  return lines
    .filter(line => !isBlank(line))
    .map(findMinInstructionLength) // mapToLong
    .reduce((sum, n) => sum + n, 0); // sum()
}

/**
 * Determines the shortest instruction length for a single barcode string.
 *
 * @param barcode The barcode string.
 * @return The smallest possible integer.
 */
function findMinInstructionLength(barcode: string): number {
  const barcodeLength = barcode.length;

  // Test every possible instruction length from 1 up to the full length of the barcode.
  // The first 'patternLength' that satisfies all constraints is guaranteed to be the minimum.
  for (let patternLength = 1; patternLength <= barcodeLength; patternLength++) {
    if (isPatternPossible(barcode, patternLength)) {
      return patternLength;
    }
  }
  return barcodeLength;
}

/**
 * Checks if a repeating instruction sequence of length patternLength can produce the barcode.
 * A pattern of length patternLength is valid if, for every index i in the barcode where the
 * character is not a '?', the color at barcode[i] matches the color at pattern[i % patternLength]
 *
 * @param barcode The target barcode string.
 * @param patternLength The candidate instruction sequence length.
 * @return true if a valid pattern exists, false otherwise.
 */
function isPatternPossible(barcode: string, patternLength: number): boolean {
  // `new char[patternLength]`: zero-filled UTF-16 code units.
  const pattern = new Uint16Array(patternLength);

  for (let charIndex = 0; charIndex < barcode.length; charIndex++) {
    const currentChar = barcode.charCodeAt(charIndex); // charAt(charIndex), a char

    // If the character is '?', it doesn't impose any constraint on the pattern.
    if (currentChar !== QUESTION) {
      const patternIndex = charIndex % patternLength;

      // Check if this position in the instruction sequence has already been assigned a different color.
      if (pattern[patternIndex] !== 0 && pattern[patternIndex] !== currentChar) {
        return false;
      }

      pattern[patternIndex] = currentChar;
    }
  }
  return true;
}

/** The char literal '?'. */
const QUESTION = '?'.charCodeAt(0);

/** `Files.lines`: lines split on \n, \r or \r\n, with no empty one after a final line break. */
function filesLines(text: string): string[] {
  const lines = text.split(/\r\n|\r|\n/);
  if (lines.at(-1) === '') lines.pop();
  return lines;
}

/** `String.isBlank()`: empty or only `Character.isWhitespace` code points. */
function isBlank(line: string): boolean {
  for (let i = 0; i < line.length; i++) {
    if (!isJavaWhitespace(line.charCodeAt(i))) return false;
  }
  return true;
}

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
