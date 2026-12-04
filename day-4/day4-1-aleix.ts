export async function day4() {
  const path = 'day-4/input.txt';
  const codes = (await Bun.file(path).text()).split('\n');

  let total = 0;

  for (const code of codes) {
    total += getMinimumInstructions(code);
  }

  console.log(total);
}

function getMinimumInstructions(code: string): number {
  outer: for (let k = 1; k < code.length; k++) {
    const visited = new Map<number, string>();

    for (let i = 0; i < code.length; i++) {
      const codeIndex = i % k;

      // If it's ?, we pass
      if (isUnknown(code[i])) continue;

      if (!visited.has(codeIndex)) {
        visited.set(codeIndex, code[i]);
        continue;
      }

      // We checked before, and if not exists, it adds it and continues, so this does not get executed
      const currentLetterToCheckWith = visited.get(codeIndex)!;

      // If we spot an invalid, we pass to the next
      if (currentLetterToCheckWith !== code[i]) {
        continue outer;
      }
    }

    // If we finish an entire code without breaking, we had a valid code
    return k;
  }

  return code.length;
}

function isUnknown(a: string): boolean {
  return a === '?';
}
