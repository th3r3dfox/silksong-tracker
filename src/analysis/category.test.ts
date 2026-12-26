import { describe, expect, test } from "vitest";
import { ACTS } from "../types/Act.ts";
import { matchesMode } from "./analyze-save.ts";
import { getCategoryView, isExcludedByGroup } from "./category.ts";
import { DATA_FILES, isToolUpgrade } from "./items.ts";
import { analysisWith, flagItem } from "./test-fixtures.ts";

const ALL_ACTS = {
  acts: ACTS,
  showMissingOnly: false,
} as const;
const MISSING_ONLY = {
  acts: ACTS,
  showMissingOnly: true,
} as const;

describe("getCategoryView", () => {
  const a = flagItem("a");
  const b = flagItem("b");
  const upgrade = flagItem("upgrade", {
    type: "tool",
    upgradeOf: "a",
  });

  test("counts obtained items and skips tool upgrades in the total", () => {
    const analysis = analysisWith([
      [a, "done"],
      [b, "missing"],
      [upgrade, "done"],
    ]);
    const view = getCategoryView(analysis, [a, b, upgrade], ALL_ACTS);
    expect(view).toMatchObject({
      obtained: 1,
      total: 2,
    });
    expect(view.cards).toHaveLength(3);
  });

  test("counts nothing as obtained without an analysis", () => {
    const view = getCategoryView(undefined, [a, b], ALL_ACTS);
    expect(view).toMatchObject({
      obtained: 0,
      total: 2,
    });
  });

  test("shows only the items of the selected area", () => {
    const inArea = flagItem("in-area", { area: "Far Fields" });
    const elsewhere = flagItem("elsewhere", { area: "Greymoor" });
    const view = getCategoryView(undefined, [inArea, elsewhere, a], {
      ...ALL_ACTS,
      area: "Far Fields",
    });
    expect(view.cards.map((card) => card.item)).toStrictEqual([inArea]);
  });

  test("hides obtained items in missing-only mode", () => {
    const analysis = analysisWith([
      [a, "done"],
      [b, "missing"],
    ]);
    const view = getCategoryView(analysis, [a, b], MISSING_ONLY);
    expect(view.cards.map((card) => card.item)).toStrictEqual([b]);
  });

  test("shows only the items that add to the completion in completion-only mode", () => {
    const options = {
      ...ALL_ACTS,
      showCompletionOnly: true,
    };
    const shown = DATA_FILES.main.flatMap(
      ({ items }) => getCategoryView(undefined, items, options).cards,
    );
    expect(shown.length).toBeGreaterThan(0);
    expect(
      shown.every(
        ({ item }) => item.completionPercent !== 0 && !isToolUpgrade(item),
      ),
    ).toBe(true);

    for (const { items } of DATA_FILES.bosses) {
      const view = getCategoryView(undefined, items, options);
      expect(view.cards).toStrictEqual([]);
    }
  });

  test("keeps an item that counts as obtained but is not done as a card", () => {
    const relic = flagItem("relic", { type: "relic" });
    const analysis = analysisWith([[relic, "inProgress", true]]);
    const view = getCategoryView(analysis, [relic], ALL_ACTS);
    expect(view).toMatchObject({
      obtained: 1,
      total: 1,
    });
    expect(view.cards[0]?.result.status).toBe("inProgress");
  });

  describe("mutually exclusive groups", () => {
    const first = flagItem("first", { group: "g" });
    const second = flagItem("second", { group: "g" });
    const analysis = analysisWith([
      [first, "done"],
      [second, "missing"],
    ]);

    test("count as one item in the total when none is obtained", () => {
      const view = getCategoryView(undefined, [first, second, a], ALL_ACTS);
      expect(view).toMatchObject({
        obtained: 0,
        total: 2,
      });
    });

    test("do not exclude an obtained item that is not done", () => {
      const view = getCategoryView(
        analysisWith([[first, "inProgress", true]]),
        [first, second],
        ALL_ACTS,
      );
      expect(view.cards.map((card) => card.excludedByGroup)).toStrictEqual([
        false,
        true,
      ]);
    });

    test("exclude only the other items of an obtained group", () => {
      const items = [first, second, a];
      const firstDone = analysisWith([[first, "done"]]);
      expect(
        items.filter((item) => isExcludedByGroup(firstDone, item, items)),
      ).toStrictEqual([second]);
      expect(isExcludedByGroup(undefined, second, items)).toBe(false);
    });

    test("leave the other items of an obtained group out of the total", () => {
      const view = getCategoryView(analysis, [first, second], ALL_ACTS);
      expect(view).toMatchObject({
        obtained: 1,
        total: 1,
      });
      expect(view.cards.map((card) => card.excludedByGroup)).toStrictEqual([
        false,
        true,
      ]);
    });

    test("hide the other items in missing-only mode, even when the act filter hides the obtained one", () => {
      const firstInAct2 = flagItem("first", {
        act: 2,
        group: "g",
      });
      const view = getCategoryView(
        analysisWith([
          [firstInAct2, "done"],
          [second, "missing"],
        ]),
        [firstInAct2, second],
        {
          acts: [1],
          showMissingOnly: true,
        },
      );
      expect(view.cards.map((card) => card.item)).toStrictEqual([]);
    });

    test("leave the other items out of the total when the act filter hides the obtained one", () => {
      const firstInAct2 = flagItem("first", {
        act: 2,
        group: "g",
      });
      const view = getCategoryView(
        analysisWith([
          [firstInAct2, "done"],
          [second, "missing"],
        ]),
        [firstInAct2, second],
        {
          acts: [1],
          showMissingOnly: false,
        },
      );
      expect(view).toMatchObject({
        obtained: 0,
        total: 0,
      });
      expect(view.cards.map((card) => card.excludedByGroup)).toStrictEqual([
        true,
      ]);
    });
  });
});

describe("matchesMode", () => {
  const steelOnly = flagItem("steel", { mode: "steel" });

  test("shows mode items when no save is loaded", () => {
    expect(matchesMode(undefined, steelOnly)).toBe(true);
  });

  test("shows mode items only for a save of that mode", () => {
    expect(matchesMode(analysisWith([], "steel"), steelOnly)).toBe(true);
    expect(matchesMode(analysisWith([]), steelOnly)).toBe(false);
  });
});
