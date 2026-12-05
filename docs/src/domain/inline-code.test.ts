import { expect, test } from "bun:test";
import { inlineCode } from "./inline-code";

test("splits backtick spans out of plain text", () => {
  expect(inlineCode("has `x ?? 0` then `y`.")).toEqual([
    { text: "has ", code: false },
    { text: "x ?? 0", code: true },
    { text: " then ", code: false },
    { text: "y", code: true },
    { text: ".", code: false },
  ]);
});

test("text without backticks stays one segment", () => {
  expect(inlineCode("plain")).toEqual([{ text: "plain", code: false }]);
  expect(inlineCode("")).toEqual([]);
});

test("double backticks hold single ones, with one padding space trimmed", () => {
  expect(inlineCode("see ``a`b`` and `` `c` ``")).toEqual([
    { text: "see ", code: false },
    { text: "a`b", code: true },
    { text: " and ", code: false },
    { text: "`c`", code: true },
  ]);
});

test("an unclosed backtick stays text", () => {
  expect(inlineCode("it's `odd")).toEqual([{ text: "it's `odd", code: false }]);
  expect(inlineCode("`a` and `b")).toEqual([
    { text: "a", code: true },
    { text: " and `b", code: false },
  ]);
});
