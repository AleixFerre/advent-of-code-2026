/**
 * Who wrote a solution. Each of us can solve every part, so a part shows up to
 * one solution per member of the team.
 * Pure: no framework, DOM or storage access.
 */

export interface Author {
  /** First name, e.g. "Arnau". */
  name: string;
  /** GitHub username, without the @. Unknown members get an initial instead of an avatar. */
  login?: string;
}

export const TEAM: readonly Author[] = [
  { name: "Aleix", login: "AleixFerre" },
  { name: "Arnau", login: "zooky12" },
  { name: "Joel", login: "Apolok99" },
];

/** The repo owner, who wrote every solution that doesn't credit anyone else. */
export const OWNER: Author = TEAM[0]!;

/**
 * The author of a solution file, read from its credits line, e.g.
 * `// Credits to Arnau @zooky12`: the member whose @username, or else first
 * name, appears in it. Files without one are the owner's.
 */
export function authorOf(source: string): Author {
  const credits = /^\s*\/\/.*\b(?:credits to|author)\b.*$/im.exec(source)?.[0];
  if (!credits) return OWNER;
  const lower = credits.toLowerCase();
  return (
    TEAM.find((member) => member.login && lower.includes(`@${member.login.toLowerCase()}`)) ??
    TEAM.find((member) => new RegExp(`\\b${member.name}\\b`, "i").test(credits)) ??
    OWNER
  );
}

/** The avatar picture GitHub serves for the author, if their username is known. */
export function avatarUrl(author: Author, size = 64): string | undefined {
  return author.login && `https://github.com/${author.login}.png?size=${size}`;
}
