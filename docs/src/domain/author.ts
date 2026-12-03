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
  /** Picture to show instead of the GitHub one, as a URL. */
  avatar?: string;
  /** Writes reference solutions to learn from: shown with the code, never reviewed or ranked. */
  reference?: boolean;
}

export const TEAM: readonly Author[] = [
  { name: "Aleix", login: "AleixFerre" },
  { name: "Arnau", login: "zooky12" },
  { name: "Joel", login: "Apolok99" },
];

/** The repo owner, who wrote every solution that doesn't credit anyone else. */
export const OWNER: Author = TEAM[0]!;

const CHECK = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#3b4a5c"/><path d="M19 33l9 9 17-19" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

/**
 * The reference solution of each part, the one the team's are measured
 * against. It is not part of the team, so it is never ranked.
 */
export const REFERENCE: Author = {
  name: "Reference",
  avatar: `data:image/svg+xml,${encodeURIComponent(CHECK)}`,
  reference: true,
};

/**
 * The author of a solution file, read from its credits line, e.g.
 * `// Credits to Arnau @zooky12`: the member whose @username, or else first
 * name, appears in it. Files opening with `// Reference solution` are the
 * reference's; files without a credits line are the owner's.
 */
export function authorOf(source: string): Author {
  if (/^\s*\/\/\s*reference solution\b/im.test(source)) return REFERENCE;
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
  if (author.avatar) return author.avatar;
  return author.login && `https://github.com/${author.login}.png?size=${size}`;
}
