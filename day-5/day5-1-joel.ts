export async function day5_alt2() {
  // Credits to Joel @Apolok99 (ported from Java)
  try {
    const content = await Bun.file('day-5/input.txt').text(); // Files.readString
    const buttons = parseButtons(content);
    const totalSum = calculateReachableSum(buttons);

    console.log('The sum of all reachable numbers (pressing 3 buttons minimum) is: ' + totalSum);

  } catch (e) {
    if (isIOException(e)) {
      console.error('Error: Could not read the file.');
    } else {
      console.error(e); // e.printStackTrace(): any other exception is printed, not rethrown
    }
  }
}

/**
 *
 * Functional interface to represent a single button press action
 */
// Java `long` becomes a JS number: every value here stays far below 2^53, so the results match.
type ButtonAction = (current: number) => number;

/**
 * Parses the string from the file into a list of ButtonAction implementations.
 *
 * @param input String of available buttons on the microwave. E.g. [9] [*9] [/2] [1->9] [oct] [bksp]
 * @return A list of available implemented button interfaces with each behaviour.
 */
function parseButtons(input: string): ButtonAction[] {
  const buttons: ButtonAction[] = [];

  const pattern = /\[(.*?)\]/g; // Regex to capture content inside square brackets.
  let matcher: RegExpExecArray | null;

  while ((matcher = pattern.exec(input)) !== null) { // matcher.find()
    const cmd = matcher[1];

    if (cmd.startsWith('*')) { // Multiplication button (e.g., [*5])
      const factor = parseLong(cmd.substring(1));
      buttons.push(current => current * factor);
    }
    else if (cmd.startsWith('/')) { // Division button (e.g., [/2])
      const divisor = parseLong(cmd.substring(1));
      buttons.push(current => Math.trunc(current / divisor)); // long division
    }
    else if (cmd.includes('->')) { // Number replacement button (e.g., [1->9])
      const parts = cmd.split('->');
      const target = parts[0];
      const replacement = parts[1];
      buttons.push(current => {
        const s = String(current); // String.valueOf(current)
        const result = s.replaceAll(target, replacement); // String.replace replaces every occurrence
        return result.length === 0 ? 0 : parseLong(result);
      });
    }
    else if (cmd === 'oct') { // Octal button (converts decimal digits to octal value)
      buttons.push(current => parseLong(current.toString(8))); // Long.toString(current, 8)
    }
    else if (cmd === 'bksp') { // Backspace button (removes the last digit)
      buttons.push(current => (current < 10) ? 0 : Math.trunc(current / 10));
    }
    else {
      // Append button [A]
      const appendVal = cmd;
      buttons.push(current => {
        if (current === 0) return parseLong(appendVal);
        return parseLong(String(current) + appendVal);
      });
    }
  }

  return buttons;
}

/**
 * Performs a search limited to depth 3 to find all reachable numbers with the buttons actions,
 * and calculate the sum of this numbers.
 *
 * @param buttons List of the available buttons (interfaces) on the microwave.
 * @return The sum of all unique numbers reached within the 3 action of the buttons.
 */
function calculateReachableSum(buttons: ButtonAction[]): number {
  // HashSet<Long>: a JS Set walks in insertion order instead of hash order; the sum is the same.
  const allReachedNumbers = new Set<number>();
  let currentLevel = new Set<number>();
  allReachedNumbers.add(0);
  currentLevel.add(0);

  for (let depth = 1; depth <= 3; depth++) {
    const nextLevel = new Set<number>();
    for (const currentVal of currentLevel) {
      for (const button of buttons) {
        const result = button(currentVal);
        nextLevel.add(result);
        allReachedNumbers.add(result);
      }
    }

    currentLevel = nextLevel;
  }

  // Sum up all unique numbers found in the set
  let sum = 0; // stream().mapToLong(Long::longValue).sum()
  for (const value of allReachedNumbers) sum += value;
  return sum;
}

/** `Long.parseLong`: an optional sign and decimal digits, else a NumberFormatException. */
function parseLong(s: string): number {
  if (!/^[+-]?\d+$/.test(s)) throw new Error(`NumberFormatException: For input string: "${s}"`);
  return Number(s);
}

/** A failed read (Bun's errors carry a code like ENOENT), Java's `IOException`. */
function isIOException(e: unknown): boolean {
  return typeof (e as { code?: unknown } | null)?.code === 'string';
}
