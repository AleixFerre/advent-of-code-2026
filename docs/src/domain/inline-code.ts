/**
 * Review text with `code` in backticks, split so the code can be shown as
 * code. A run of backticks opens a span and the same run closes it, as in
 * Markdown, so ``a`b`` holds a backtick. A run left unclosed stays text.
 * Pure: no framework, DOM or storage access.
 */

export interface TextSegment {
  text: string;
  code: boolean;
}

export function inlineCode(text: string): TextSegment[] {
  const segments: TextSegment[] = [];
  const push = (part: string, code: boolean) => {
    if (!part) return;
    const last = segments.at(-1);
    if (last && !last.code && !code) last.text += part;
    else segments.push({ text: part, code });
  };
  let rest = 0;
  for (const match of text.matchAll(/(`+)([\s\S]*?[^`])\1(?!`)/g)) {
    push(text.slice(rest, match.index), false);
    // Markdown trims one space on each side when both are there, so `` `x` `` can show backticks.
    const body = match[2]!;
    push(/^ .* $/s.test(body) && body.trim() ? body.slice(1, -1) : body, true);
    rest = match.index + match[0].length;
  }
  push(text.slice(rest), false);
  return segments;
}
