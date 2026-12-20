import { describe, expect, test } from "vitest";
import logicJSON from "../data/logic/compiled.json" with { type: "json" };
import evidenceJSON from "../data/logic/leaves-evidence.json" with { type: "json" };
import leavesJSON from "../data/logic/leaves.json" with { type: "json" };
import locationsJSON from "../data/logic/locations.json" with { type: "json" };
import type { Item } from "../types/Item.ts";
import type { SaveAnalysis } from "./analyze-save.ts";
import { analyzeManualMarks } from "./analyze-save.ts";
import { ALL_ITEMS, getItemKey, ITEMS_BY_KEY } from "./items.ts";
import type { CompiledLogic } from "./logic-schema.ts";
import { logicSchema } from "./logic-schema.ts";
import { indexLogic } from "./logic-solver.ts";
import {
  findOutOfReachKeys,
  getLogicLeaves,
  getOutOfReachItemKeys,
} from "./reachability.ts";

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
      (key) => !ITEMS_BY_KEY.has(key),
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
      (key) => key === undefined || !ITEMS_BY_KEY.has(key),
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

// Leaf 0 is the dash, and node 0 (symbol 1) needs it.
const FIXTURE_LOGIC = {
  crestLeaves: [],
  crestRequiredLeaves: [],
  leaves: ["dash"],
  locations: {
    "Far Chest": [{ allOf: [1] }],
  },
  rooms: {
    Room_Far: [1],
    Room_Start: [-1],
  },
  rules: [[{ allOf: [0] }]],
  silkspearCrestLeaves: [],
  silkspearLeaf: 0,
  source: "test",
} as const satisfies CompiledLogic;

function sceneItem(id: string, scene: string): Item {
  return {
    act: 1,
    description: "",
    icon: "icon.png",
    id,
    label: id,
    link: "https://example.com",
    scene,
    type: "sceneVisited",
  };
}

function analysisWith(obtainedKeys: readonly string[]): SaveAnalysis {
  return {
    mode: undefined,
    stats: undefined,
    items: Object.fromEntries(
      obtainedKeys.map((key) => [
        key,
        {
          countsAsObtained: true,
          secrets: [],
          status: "done",
          value: undefined,
        },
      ]),
    ),
  };
}

describe("findOutOfReachKeys", () => {
  const dash = {
    act: 1,
    description: "",
    flag: "dash",
    icon: "icon.png",
    id: "dash",
    label: "dash",
    link: "https://example.com",
    type: "flag",
  } as const satisfies Item;
  const data = {
    items: [
      dash,
      sceneItem("start", "Room_Start"),
      sceneItem("far", "Room_Far"),
      sceneItem("chest", "Room_Start"),
      sceneItem("unknown", "Room_Unknown"),
    ],
    leaves: [
      {
        items: ["flag:dash"],
        kind: "items",
      },
    ],
    locations: {
      "sceneVisited:chest": ["Far Chest"],
    },
    logic: indexLogic(FIXTURE_LOGIC),
  } as const;

  test("marks the rooms and locations that need a missing item", () => {
    expect([
      ...findOutOfReachKeys(data, analysisWith([]), undefined),
    ]).toStrictEqual(["sceneVisited:far", "sceneVisited:chest"]);
  });

  test("marks nothing once the item is obtained", () => {
    expect([
      ...findOutOfReachKeys(data, analysisWith(["flag:dash"]), undefined),
    ]).toStrictEqual([]);
  });

  test("does not mark obtained items", () => {
    expect([
      ...findOutOfReachKeys(
        data,
        analysisWith(["sceneVisited:far"]),
        undefined,
      ),
    ]).toStrictEqual(["sceneVisited:chest"]);
  });
});

describe("getLogicLeaves", () => {
  test("throws when a leaf of the logic has no entry", () => {
    expect(() => getLogicLeaves(FIXTURE_LOGIC, {})).toThrow(
      'The logic leaf "dash" has no entry',
    );
  });
});
