import { describe, expect, test } from "bun:test";
import { authorSlug, dayViews, parseViewPath, viewPath } from "./day-view";

test("authorSlug is the lower-case first name", () => {
  expect(authorSlug({ name: "Arnau", login: "zooky12" })).toBe("arnau");
});

describe("viewPath", () => {
  test("leaves out what isn't picked", () => {
    expect(viewPath({ part: 2 })).toBe("part/2");
    expect(viewPath({ part: 2, tab: "review" })).toBe("part/2/review");
    expect(viewPath({ part: 1, author: "joel" })).toBe("part/1/joel");
    expect(viewPath({ part: 2, author: "arnau", tab: "code" })).toBe("part/2/arnau/code");
  });

  test("is read back by parseViewPath", () => {
    for (const view of [{ part: 2 }, { part: 1, tab: "review" }, { part: 2, author: "joel", tab: "code" }] as const) {
      expect(parseViewPath(viewPath(view))).toEqual(view);
    }
  });
});

describe("parseViewPath", () => {
  test("the day alone is part 1", () => {
    expect(parseViewPath(undefined)).toEqual({ part: 1 });
    expect(parseViewPath("")).toEqual({ part: 1 });
  });

  test("ignores slashes around it", () => {
    expect(parseViewPath("/part/2/arnau/")).toEqual({ part: 2, author: "arnau" });
  });

  test("rejects what isn't a view", () => {
    expect(parseViewPath("part/3")).toBeUndefined();
    expect(parseViewPath("parts/1")).toBeUndefined();
    expect(parseViewPath("part/1/review/arnau")).toBeUndefined();
    expect(parseViewPath("part/1/arnau/joel")).toBeUndefined();
    expect(parseViewPath("part/1/arnau/review/x")).toBeUndefined();
  });
});

test("dayViews lists every part, author and tab combination", () => {
  const views = dayViews([
    { part: 1, authors: ["aleix"], tabs: ["code"] },
    { part: 2, authors: [], tabs: ["code", "review"] },
  ]);
  expect(views.map(viewPath)).toEqual([
    "part/1",
    "part/1/code",
    "part/1/aleix",
    "part/1/aleix/code",
    "part/2",
    "part/2/code",
    "part/2/review",
  ]);
});
