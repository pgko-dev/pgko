import { describe, expect, test } from "bun:test";

import {
  type BundleListSearch,
  validateBundleListSearch,
  validateCollaborationBundleSearch,
  validateProfileBundleSearch,
} from "../bundle-list-search";

describe("bundle list URL state", () => {
  test("retains incomplete text and valid filters without accepting API-only scope parameters", () => {
    expect(
      validateBundleListSearch({
        q: "曲",
        diff: [3, 5],
        level: ["7", "7+", "other"],
        tag: ["remix"],
        sort: "downloads",
        order: "asc",
        userId: "someone-else",
        draftsOnly: true,
        cursor: "stale-page",
      }),
    ).toEqual({
      q: "曲",
      diff: [3, 5],
      level: ["7", "7+", "other"],
      tag: ["remix"],
      sort: "downloads",
      order: "asc",
    });
  });

  test("WORLD’S END takes precedence over other chart filters across list routes", () => {
    const mixed = { diff: [3, 4, 5], level: ["14+"], tag: ["remix"] };
    const expected: BundleListSearch = { diff: [4], level: undefined, tag: ["remix"] };
    expect(validateBundleListSearch(mixed)).toEqual(expected);
    expect(validateProfileBundleSearch({ ...mixed, mode: "draft" })).toEqual({
      ...expected,
      mode: "draft",
    });
    expect(validateCollaborationBundleSearch({ ...mixed, status: "accepted" })).toEqual({
      ...expected,
      status: "accepted",
    });
    expect(validateBundleListSearch({ level: ["worlds-end"] })).toEqual({
      diff: [4],
      level: undefined,
    });
  });

  test("invalid fields fall back independently without losing valid search state", () => {
    expect(
      validateBundleListSearch({
        q: "valid search",
        sort: "unsupported",
        order: "asc",
        diff: [99],
        level: ["0"],
        tag: ["invalid!"],
      }),
    ).toEqual({
      q: "valid search",
      sort: undefined,
      order: "asc",
      diff: undefined,
      level: undefined,
      tag: undefined,
    });
    expect(validateBundleListSearch({ q: { nested: true }, order: ["desc"] })).toEqual({
      q: undefined,
      order: undefined,
    });
  });

  test("accepts numeric and boolean-looking search text from hand-written URLs", () => {
    expect(validateBundleListSearch({ q: 123 }).q).toBe("123");
    expect(validateBundleListSearch({ q: false }).q).toBe("false");
  });

  test("scope tabs are accepted only by their owning routes", () => {
    expect(validateProfileBundleSearch({ mode: "draft", q: "test" })).toEqual({
      mode: "draft",
      q: "test",
    });
    expect(validateCollaborationBundleSearch({ status: "accepted", order: "asc" })).toEqual({
      status: "accepted",
      order: "asc",
    });
    expect(validateBundleListSearch({ mode: "draft", status: "accepted" })).toEqual({});
    expect(validateProfileBundleSearch({ mode: "invalid" })).toEqual({ mode: undefined });
    expect(validateCollaborationBundleSearch({ status: "invalid" })).toEqual({ status: undefined });
  });
});
