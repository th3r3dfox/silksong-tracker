import { describe, expect, test } from "vitest";
import type { CompiledLogic } from "../src/analysis/logic-schema.ts";
import { indexLogic, LogicSolver } from "../src/analysis/logic-solver.ts";
import { compileLogic } from "./logic-compiler.ts";
import type { SourceAlternative } from "./logic-source.ts";

const LOCATION = "Chest";

type Groups = Readonly<Record<string, readonly SourceAlternative[]>>;

function getGroups(groups: Groups) {
  return Object.fromEntries(
    Object.entries(groups).map(([name, alternatives]) => [
      name,
      { alternatives },
    ]),
  );
}

/** Compiles logic with one tracker item in "Chest" and one tracker scene, "Room_01". */
function compile(
  locations: Groups,
  requirements: Groups = {},
  nodes: readonly string[] = [],
) {
  return compileLogic(
    {
      logic: {
        abstract_requirements: getGroups(requirements),
        requirements: getGroups(locations),
      },
      room_geometry: {
        rooms: [
          {
            in_game_id: "room_01",
            nodes: nodes.map((id) => ({ id })),
          },
        ],
      },
    },
    { item: [LOCATION] },
    ["Room_01"],
  );
}

function canReachChest(logic: CompiledLogic, had: readonly string[]): boolean {
  const counts = logic.leaves.map((name) => (had.includes(name) ? 1 : 0));
  const solver = new LogicSolver(indexLogic(logic), counts);
  return solver.isLocationReachable(LOCATION);
}

describe("constants", () => {
  test.each([
    "Technique: Pogo",
    "Option: Proficient Combat",
    "Option: Entrance Randomizer On",
  ])("%s is never met", (name) => {
    const { logic, unreachable } = compile(
      { [LOCATION]: [{ all_of: [name] }] },
      { [name]: [{}] },
    );
    expect(logic.locations).toStrictEqual({});
    expect(unreachable).toStrictEqual([LOCATION]);
  });

  test("another option is met if it has an alternative", () => {
    const { logic } = compile(
      { [LOCATION]: [{ all_of: ["Option: A"] }, { all_of: ["Option: B"] }] },
      {
        "Option: A": [],
        "Option: B": [{ all_of: ["Key"] }],
      },
    );
    expect(logic.locations).toStrictEqual({ [LOCATION]: [{}] });
  });

  test("the Steel Soul options are left for the save to decide", () => {
    const name = "Option: Steel Soul On";
    const { logic } = compile(
      { [LOCATION]: [{ all_of: [name] }] },
      { [name]: [{}] },
    );
    expect(logic.leaves).toContain(name);
    expect(canReachChest(logic, [])).toBe(false);
    expect(canReachChest(logic, [name])).toBe(true);
  });

  test("a constant carries over to what depends on it", () => {
    const { unreachable } = compile(
      { [LOCATION]: [{ all_of: ["Outer"] }] },
      {
        Inner: [{ all_of: ["Technique: Pogo"] }],
        Outer: [{ all_of: ["Inner"] }],
        "Technique: Pogo": [{}],
      },
    );
    expect(unreachable).toStrictEqual([LOCATION]);
  });

  test("an alternative that needs a skip is never met", () => {
    const { logic } = compile({
      [LOCATION]: [{ minimum_skip_tier: 1 }, { all_of: ["Key"] }],
    });
    expect(canReachChest(logic, [])).toBe(false);
    expect(canReachChest(logic, ["Key"])).toBe(true);
  });
});

describe("any of", () => {
  const requirements = {
    Always: [{}],
    "Technique: Pogo": [{}],
  };

  test("what is always met lowers how many of the others are needed", () => {
    const { logic } = compile(
      {
        [LOCATION]: [
          {
            any_of: ["Always", "Key A", "Key B", "Key C"],
            minimum_any_of: 3,
          },
        ],
      },
      requirements,
    );
    expect(canReachChest(logic, ["Key A"])).toBe(false);
    expect(canReachChest(logic, ["Key A", "Key C"])).toBe(true);
  });

  test("nothing else is needed when enough is always met", () => {
    const { logic } = compile(
      { [LOCATION]: [{ any_of: ["Always", "Key"] }] },
      requirements,
    );
    expect(canReachChest(logic, [])).toBe(true);
  });

  test("is never met when too few are left", () => {
    const { unreachable } = compile(
      {
        [LOCATION]: [
          {
            any_of: ["Technique: Pogo", "Key"],
            minimum_any_of: 2,
          },
        ],
      },
      requirements,
    );
    expect(unreachable).toStrictEqual([LOCATION]);
  });
});

describe("what is kept", () => {
  test("a location that another one needs, but not an unused one", () => {
    const { logic } = compile({
      [LOCATION]: [{ required_locations: ["Lever"] }],
      Lever: [{ all_of: ["Key"] }],
      Other: [{ all_of: ["Other Key"] }],
    });
    expect(Object.keys(logic.locations)).toStrictEqual([LOCATION, "Lever"]);
    expect(logic.leaves).not.toContain("Other Key");
    expect(canReachChest(logic, ["Key"])).toBe(true);
  });

  test("the counted items of an unused node are not leaves", () => {
    const { logic } = compile(
      { [LOCATION]: [{ all_of: ["Used"] }] },
      {
        Unused: [
          {
            item_counts: [
              {
                items: ["Unused Item"],
                minimum: 2,
              },
            ],
          },
        ],
        Used: [
          {
            item_counts: [
              {
                items: ["Used Item"],
                minimum: 2,
              },
            ],
          },
        ],
      },
    );
    expect(logic.leaves).toContain("Used Item");
    expect(logic.leaves).not.toContain("Unused Item");
  });

  test("a room is found by its scene in any letter case", () => {
    const { logic } = compile(
      { [LOCATION]: [{}] },
      {
        "Room Node: door": [{}],
        "Room Node: ledge": [{ all_of: ["Key"] }],
      },
      ["door", "ledge"],
    );
    expect(Object.keys(logic.rooms)).toStrictEqual(["Room_01"]);
    expect(logic.rooms["Room_01"]).toContain(-1);
  });

  test("a room that only leads to itself is left out", () => {
    const { logic, unreachable } = compile(
      { [LOCATION]: [{}] },
      { "Room Node: door": [{ all_of: ["Room Node: door"] }] },
      ["door"],
    );
    expect(logic.rooms).toStrictEqual({});
    expect(unreachable).toStrictEqual(["Room_01"]);
  });
});

test("an item that is mapped to an unknown location throws", () => {
  expect(() => compile({})).toThrow("unknown location: Chest");
});
