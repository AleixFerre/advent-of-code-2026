export async function day8_alt2() {
  // Credits to Joel @Apolok99 (ported from Java)
  try {
    const lines = readAllLines(await Bun.file('day-8/input.txt').text());

    if (lines.length < 3) {
      throw new Error("input.txt must contain: Seed, Password Start, and Password Length."); // IllegalArgumentException
    }

    let seed: string | null = null;
    let passwordStart: number | null = null; // Integer
    let passwordLength: number | null = null; // Integer

    for (const line of lines) {
      if (javaTrim(line) === '') continue; // Skip empty lines

      const parts = splitLimit2(line, ':');
      if (parts.length < 2) continue; // Skip lines that don't follow "Key: Value" format

      const key = javaTrim(parts[0]);
      const value = javaTrim(parts[1]);

      switch (key) {
        case "Seed":
          seed = value;
          break;
        case "Password start":
          passwordStart = parseInt32(value);
          break;
        case "Password length":
          passwordLength = parseInt32(value);
          break;
      }
    }

    const resultPassword = findPasswordFromSeed(seed, unbox(passwordStart, 'passwordStart'), unbox(passwordLength, 'passwordLength'));

    console.log("Extracted Password: " + resultPassword);

  } catch (e) {
    if (isIOException(e)) {
      console.error("File Error: Could not read 'input.txt'. Ensure it exists in the project root.");
    } else if (e instanceof NumberFormatException) {
      console.error("Parsing Error: Please ensure Password Start and Length are valid integers.");
    } else {
      console.error("An unexpected error occurred: " + (e as Error).message);
    }
  }
}

/**
 * Performs the string extension algorithm efficiently.
 *
 * @param seed             The initial starting string.
 * @param passwordStart    The 1-based index where the password begins in the extended string.
 * @param passwordLength   The number of characters to extract for the password.
 * @return                 The extracted password substring.
 */
function findPasswordFromSeed(seed: string | null, passwordStart: number, passwordLength: number): string {
  // `new StringBuilder(seed)`: a growable char array; a null seed throws NullPointerException.
  if (seed === null) throw new Error('Cannot invoke "String.length()" because "str" is null');
  const sb: string[] = seed.split('');

  // The last character needed is at 1-based index: (passwordStart + passwordLength - 1).
  // Java `int` arithmetic: the values here stay far below 2^31, so it can't overflow.
  const requiredLength = passwordStart + passwordLength - 1;

  // step represents the current step number (N) and also the count of characters to extract/reverse.
  let step = 1;

  while (sb.length < requiredLength) {
    const startIndex = step - 1;
    const endIndex = startIndex + step;

    // Ensure it doesn't read past the current string length.
    // Based on the algorithm's growth, sb.length() will always be >= endIndex.
    if (endIndex <= sb.length) {
      // Extract segment -> Reverse it -> Append to end
      const segment = substring(sb, startIndex, endIndex);
      const reversedSegment = segment.split('').reverse(); // new StringBuilder(segment).reverse()
      for (const c of reversedSegment) sb.push(c); // sb.append(reversedSegment)
    } else {
      // Fallback safety: If N exceeds current capacity, take whatever is available from startIndex
      const segment = substring(sb, startIndex, sb.length);
      for (const c of segment.split('').reverse()) sb.push(c);
    }

    step++;
  }

  // Extract the target password using 0-based indexing logic:
  // Start at (passwordStart - 1) for exactly 'passwordLength' characters.
  return substring(sb, passwordStart - 1, passwordStart - 1 + passwordLength);
}

/** `StringBuilder.substring`: a new String, or StringIndexOutOfBoundsException when the range is out of bounds. */
function substring(sb: string[], start: number, end: number): string {
  if (start < 0 || start > end || end > sb.length) {
    throw new Error(`begin ${start}, end ${end}, length ${sb.length}`);
  }
  return sb.slice(start, end).join('');
}

/** `Files.readAllLines`: lines split on \n, \r or \r\n, with no empty one after a final line break. */
function readAllLines(text: string): string[] {
  const lines = text.split(/\r\n|\r|\n/);
  if (lines.at(-1) === '') lines.pop();
  return lines;
}

/** `String.trim()`: strips every char up to U+0020 from both ends. */
function javaTrim(s: string): string {
  let start = 0;
  let end = s.length;
  while (start < end && s.charCodeAt(start) <= 0x20) start++;
  while (end > start && s.charCodeAt(end - 1) <= 0x20) end--;
  return s.slice(start, end);
}

/** `line.split(":", 2)`: at most two parts, the second keeps any later ':' (JS's limit would drop them). */
function splitLimit2(line: string, sep: string): string[] {
  const i = line.indexOf(sep);
  return i < 0 ? [line] : [line.slice(0, i), line.slice(i + sep.length)];
}

class NumberFormatException extends Error {}

/** `Integer.parseInt`: an optional sign and decimal digits within int range, else a NumberFormatException. */
function parseInt32(s: string): number {
  const n = Number(s);
  if (!/^[+-]?\d+$/.test(s) || n < -2147483648 || n > 2147483647) {
    throw new NumberFormatException(`For input string: "${s}"`);
  }
  return n;
}

/** Passing an `Integer` to an `int` parameter unboxes it: a null one throws NullPointerException. */
function unbox(v: number | null, name: string): number {
  if (v === null) throw new Error(`Cannot invoke "java.lang.Integer.intValue()" because "${name}" is null`);
  return v;
}

/** A failed read (Bun's errors carry a code like ENOENT), Java's `IOException`. */
function isIOException(e: unknown): boolean {
  return typeof (e as { code?: unknown } | null)?.code === 'string';
}
