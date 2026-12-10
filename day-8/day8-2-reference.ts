// Reference solution
/**
 * The string never needs to be built, which matters now that the password
 * sits past the 1e14th letter. Step N appends the letters N..2N-1 reversed,
 * so every letter past the seed is a copy of one earlier letter, and
 * arithmetic alone says which: after step N the string holds
 * seed + N(N+1)/2 letters, so a square root finds the step that wrote a
 * position, and the offset inside that step's block gives its source.
 * The source sits near 2N ≈ 2√(2p): a position near 1e14 falls to ~3e7,
 * then ~1.5e4, and reaches the seed in a handful of jumps.
 * Every number stays below 1e15, far inside the 2^53 doubles hold exactly.
 */
export async function day8_2_reference() {
  const input = await Bun.file('day-8/input.txt').text();
  console.log(solve(input));
}

const START_SHIFT = 100_000_000_000_000;

function solve(input: string): string {
  const { seed, start, length } = parse(input);
  return readPassword(seed, start + START_SHIFT - 1, length);
}

function parse(input: string) {
  const match = /Seed: (\w+)\s+Password start: (\d+)\s+Password length: (\d+)/.exec(input);
  if (!match) throw new Error('Unexpected input');
  const [, seed, start, length] = match;
  return { seed, start: Number(start), length: Number(length) };
}

function readPassword(seed: string, firstPosition: number, length: number): string {
  return Array.from({ length }, (_, i) => letterAt(seed, firstPosition + i)).join('');
}

/** The letter at a 0-based position of the extended string. */
function letterAt(seed: string, position: number): string {
  // A seed of 2+ letters makes every source strictly earlier, so this ends.
  while (position >= seed.length) position = sourceOf(position - seed.length);
  return seed.charAt(position);
}

/** Where the `appended`-th letter added after the seed (0-based) was copied from. */
function sourceOf(appended: number): number {
  const step = stepThatWrote(appended);
  const offsetInBlock = appended - triangle(step - 1);
  // Step N reads the 0-based positions N-1 .. 2N-2 and writes them last one first.
  return 2 * step - 2 - offsetInBlock;
}

/** The step N whose block holds the appended letter: triangle(N-1) <= appended < triangle(N). */
function stepThatWrote(appended: number): number {
  let previous = Math.floor((Math.sqrt(8 * appended + 1) - 1) / 2);
  // The square root can land one off from the exact integer answer.
  while (triangle(previous) > appended) previous--;
  while (triangle(previous + 1) <= appended) previous++;
  return previous + 1;
}

function triangle(n: number): number {
  return (n * (n + 1)) / 2;
}
