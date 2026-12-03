import { describe, expect, test } from "bun:test";
import { authorOf, avatarUrl, OWNER, REFERENCE, TEAM } from "./author";

const [aleix, arnau, joel] = TEAM;

describe("authorOf", () => {
  test("a file without credits is the owner's", () => {
    expect(authorOf("export async function day1() {\n  const x = 1;\n}")).toBe(OWNER);
  });

  test("the @username in the credits line wins", () => {
    expect(authorOf("export async function f() {\n  // Credits to Arnau @zooky12\n}")).toBe(arnau!);
    expect(authorOf("  // credits to @APOLOK99")).toBe(joel!);
  });

  test("falls back to the first name", () => {
    expect(authorOf("  // Credits to Joel (ported from Java).")).toBe(joel!);
  });

  test("names outside the credits line don't count", () => {
    expect(authorOf("  // Faster than Arnau's version\n  let x = 0;")).toBe(aleix!);
  });

  test("an unknown name is the owner's", () => {
    expect(authorOf("  // Credits to Someone Else")).toBe(OWNER);
  });
});

test("reference solutions are credited to the reference, not the owner", () => {
  expect(authorOf("// Reference solution\nexport async function day1_reference() {}")).toBe(REFERENCE);
  expect(REFERENCE.reference).toBe(true);
  expect(avatarUrl(REFERENCE)).toStartWith("data:image/svg+xml,");
});

test("avatarUrl", () => {
  expect(avatarUrl(arnau!)).toBe("https://github.com/zooky12.png?size=64");
  expect(avatarUrl({ name: "Nobody" })).toBeUndefined();
});
