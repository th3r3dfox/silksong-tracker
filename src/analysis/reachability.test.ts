import { describe, expect, test } from "vitest";
import logicJSON from "../data/logic/compiled.json" with { type: "json" };
import evidenceJSON from "../data/logic/leaves-evidence.json" with { type: "json" };
import leavesJSON from "../data/logic/leaves.json" with { type: "json" };
import locationsJSON from "../data/logic/locations.json" with { type: "json" };
import { analyzeManualMarks } from "./analyze-save.ts";
import { ALL_ITEMS, getItemKey } from "./items.ts";
import { logicSchema } from "./logic-schema.ts";
import { getOutOfReachItemKeys } from "./reachability.ts";

const ITEM_KEYS: ReadonlySet<string> = new Set(
  ALL_ITEMS.map((item) => getItemKey(item)),
);

function getKey(id: string): string {
  const item = ALL_ITEMS.find((element) => element.id === id);
  if (item === undefined) {
    throw new Error(`No item has the ID: ${id}`);
  }
  return getItemKey(item);
}

describe("logic data", () => {
  test("the compiled logic matches its schema", () => {
    expect(logicSchema.parse(logicJSON)).toStrictEqual(logicJSON);
  });

  test("location map keys are tracker item keys", () => {
    const unknown = Object.keys(locationsJSON).filter(
      (key) => !ITEM_KEYS.has(key),
    );
    expect(unknown).toStrictEqual([]);
  });

  test("every leaf has its evidence", () => {
    expect(Object.keys(evidenceJSON)).toStrictEqual(Object.keys(leavesJSON));
  });

  test("leaf items are tracker item keys", () => {
    const keys = Object.values(leavesJSON).flatMap((leaf) => [
      ...("items" in leaf ? leaf.items : []),
      ...("anyOf" in leaf
        ? leaf.anyOf.flatMap((member) =>
            "items" in member ? member.items : [],
          )
        : []),
    ]);
    const unknown = keys.filter(
      (key) => key === undefined || !ITEM_KEYS.has(key),
    );
    expect(unknown).toStrictEqual([]);
  });
});

describe("reachability", () => {
  const nothing = getOutOfReachItemKeys(
    analyzeManualMarks(new Set(), undefined),
    undefined,
  );

  test("the first room is reachable with nothing", () => {
    expect(nothing.has(getKey("chest-tut-01-bone-chest"))).toBe(false);
  });

  test("Silk Soar is needed for late items", () => {
    expect(nothing.has(getKey("ability-silk-soar"))).toBe(true);
  });

  test("with everything else obtained, no journal entry is out of reach", () => {
    const everythingButJournal = analyzeManualMarks(
      new Set(
        ALL_ITEMS.filter((item) => item.type !== "journal").map((item) =>
          getItemKey(item),
        ),
      ),
      undefined,
    );
    expect([
      ...getOutOfReachItemKeys(everythingButJournal, undefined),
    ]).toStrictEqual([]);
  });

  test("obtained items are never out of reach", () => {
    const silkSoar = analyzeManualMarks(
      new Set([getKey("ability-silk-soar")]),
      undefined,
    );
    expect(
      getOutOfReachItemKeys(silkSoar, undefined).has(
        getKey("ability-silk-soar"),
      ),
    ).toBe(false);
  });
});
