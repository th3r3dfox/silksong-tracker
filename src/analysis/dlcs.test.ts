import { describe, expect, test } from "vitest";
import { ACTS } from "../types/Act.ts";
import { DLCS } from "../types/DLC.ts";
import { getCategoryCompletionIn, getCategoryView } from "./category.ts";
import { getDLCsOfVersion } from "./dlcs.ts";
import { ALL_ITEMS, getItemKey, getItemScene } from "./items.ts";
import { flagItem } from "./test-fixtures.ts";

describe("getDLCsOfVersion", () => {
  test.each([
    ["1.0.28324", []],
    ["1.0.30000", []],
    ["1.1.33339", ["sea-of-sorrow"]],
    ["1.10.1", ["sea-of-sorrow"]],
    ["2.0.1", ["sea-of-sorrow"]],
  ] as const)("version %s has %j", (version, dlcs) => {
    expect(getDLCsOfVersion(version)).toStrictEqual(dlcs);
  });
});

describe("the DLC filter", () => {
  const category = {
    completionPercent: 1,
    items: [flagItem("base"), flagItem("dlc", { dlc: "sea-of-sorrow" })],
    label: "Category",
  };

  test.each([
    {
      count: 2,
      dlcs: DLCS,
    },
    {
      count: 1,
      dlcs: [],
    },
  ] as const)(
    "with $dlcs, shows and counts $count items",
    ({ count, dlcs }) => {
      const view = getCategoryView(undefined, category.items, {
        acts: ACTS,
        dlcs,
        showMissingOnly: false,
      });
      expect(view.cards).toHaveLength(count);
      expect(view.total).toBe(count);
      expect(getCategoryCompletionIn(undefined, category, dlcs)?.total).toBe(
        count,
      );
    },
  );
});

test("every item in a room of the Sea of Sorrow is marked as part of it", () => {
  const unmarkedKeys = ALL_ITEMS.filter(
    (item) =>
      getItemScene(item)?.startsWith("Bay_") === true
      && item.dlc !== "sea-of-sorrow",
  ).map((item) => getItemKey(item));
  expect(unmarkedKeys).toStrictEqual([]);
});
