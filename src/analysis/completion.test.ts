import { describe, expect, test } from "vitest";
import { getCategoryCompletion } from "./completion.ts";
import { flagItem } from "./test-fixtures.ts";

describe("getCategoryCompletion", () => {
  test("counts the items of a group once", () => {
    const first = flagItem("first", { group: "g" });
    const second = flagItem("second", { group: "g" });
    const other = flagItem("other");
    const category = { completionPercent: 1 };
    const items = [first, second, other];

    expect(getCategoryCompletion(category, items, () => false)).toStrictEqual({
      obtained: 0,
      total: 2,
    });
    expect(
      getCategoryCompletion(category, items, (item) => item === second),
    ).toStrictEqual({
      obtained: 1,
      total: 2,
    });
  });

  test("only counts complete upgrades when several items are needed", () => {
    const shards = ["a", "b", "c", "d", "e"].map((id) => flagItem(id));
    const category = {
      completionItemsNeeded: 4,
      completionPercent: 1,
    };
    const obtained = new Set(shards.slice(0, 5));

    expect(
      getCategoryCompletion(category, shards, (item) => obtained.has(item)),
    ).toStrictEqual({
      obtained: 1,
      total: 1.25,
    });
  });

  test("does not count items worth nothing toward an upgrade", () => {
    const shards = ["a", "b", "c"].map((id) => flagItem(id));
    const starting = flagItem("starting", { completionPercent: 0 });
    const category = {
      completionItemsNeeded: 4,
      completionPercent: 1,
    };

    expect(
      getCategoryCompletion(category, [...shards, starting], () => true),
    ).toStrictEqual({
      obtained: 0,
      total: 0.75,
    });
  });
});
