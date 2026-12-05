// The upper limit for the microwave display; numbers above this are ignored.
const MAX_DISPLAY_VALUE = 9999;

export async function day5_2_alt2() {
  // Credits to Joel @Apolok99 (ported from Java)
  try {
    const content = await Bun.file('day-5/input.txt').text(); // Files.readString
    const buttons = parseButtons(content);
    const totalSum = calculateAllReachableSum(buttons);

    console.log('The sum of all reachable numbers is: ' + totalSum);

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
 * Performs a traversal to find all reachable numbers with the buttons actions.
 * The search continues as long as the resulting number is within MAX_DISPLAY_VALUE.
 *
 * @param buttons List of the available buttons (interfaces) on the microwave.
 * @return The sum of all unique numbers discovered during the traversal.
 */
function calculateAllReachableSum(buttons: ButtonAction[]): number {
  // HashSet<Long>: a JS Set walks in insertion order instead of hash order; the sum is the same.
  const visited = new Set<number>();
  // `LinkedList` as a Queue: an array read from a moving head, so poll() stays O(1).
  const queue: number[] = [];
  let head = 0;
  visited.add(0);
  queue.push(0);

  while (head < queue.length) { // !queue.isEmpty()
    const current = queue[head++]; // queue.poll()

    for (const button of buttons) {
      const nextVal = button(current);
      if (nextVal <= MAX_DISPLAY_VALUE) {
        if (!visited.has(nextVal)) { // If we haven't seen this number before, add it to the queue for further exploration
          visited.add(nextVal);
          queue.push(nextVal);
        }
      }
    }
  }

  // Sum all unique numbers discovered during traversal
  let sum = 0; // stream().mapToLong(Long::longValue).sum()
  for (const value of visited) sum += value;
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
