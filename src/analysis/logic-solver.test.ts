import { describe, expect, test } from "vitest";
import type { CompiledLogic } from "./logic-schema.ts";
import { indexLogic, LogicSolver } from "./logic-solver.ts";

// The symbols: the leaves come first, then the nodes.
const HUNTER = 0;
const ARCHITECT = 1;
const SILKSPEAR = 2;
const DASH = 3;
const KEY = 4;
const NODE_A = 5;
const NODE_B = 6;
const ALWAYS = -1;

const BASE_LOGIC = {
  crestLeaves: [HUNTER, ARCHITECT],
  crestRequiredLeaves: [DASH],
  leaves: ["Crest: Hunter", "Crest: Architect", "Silkspear", "Dash", "Key"],
  locations: {},
  rooms: {},
  rules: [],
  silkspearCrestLeaves: [HUNTER],
  silkspearLeaf: SILKSPEAR,
  source: "",
} as const satisfies CompiledLogic;

function solve(
  logic: Partial<CompiledLogic>,
  had: Readonly<Record<number, number>>,
): LogicSolver {
  return new LogicSolver(
    indexLogic({
      ...BASE_LOGIC,
      ...logic,
    }),
    BASE_LOGIC.leaves.map((_name, symbol) => had[symbol] ?? 0),
  );
}

function canReach(
  alternative: CompiledLogic["rules"][number][number],
  had: Readonly<Record<number, number>>,
): boolean {
  return solve(
    {
      locations: {
        target: [alternative],
      },
    },
    had,
  ).isLocationReachable("target");
}

describe("alternatives", () => {
  test("need every symbol of `allOf`", () => {
    expect(canReach({ allOf: [KEY, SILKSPEAR] }, { [KEY]: 1 })).toBe(false);
    expect(
      canReach(
        { allOf: [KEY, SILKSPEAR] },
        {
          [KEY]: 1,
          [SILKSPEAR]: 1,
        },
      ),
    ).toBe(true);
  });

  test("need `minimumAnyOf` symbols of `anyOf`, or one by default", () => {
    const anyOf = [KEY, SILKSPEAR];
    expect(canReach({ anyOf }, {})).toBe(false);
    expect(canReach({ anyOf }, { [KEY]: 1 })).toBe(true);
    expect(
      canReach(
        {
          anyOf,
          minimumAnyOf: 2,
        },
        { [KEY]: 1 },
      ),
    ).toBe(false);
  });

  test("need the summed counts of `itemCounts`", () => {
    expect(canReach({ itemCounts: [[[KEY], 3]] }, { [KEY]: 2 })).toBe(false);
    expect(canReach({ itemCounts: [[[KEY], 3]] }, { [KEY]: 3 })).toBe(true);
  });

  test("only count a skill that requires a crest when one is had", () => {
    expect(canReach({ allOf: [DASH] }, { [DASH]: 1 })).toBe(false);
    expect(
      canReach(
        { allOf: [DASH] },
        {
          [DASH]: 1,
          [HUNTER]: 1,
        },
      ),
    ).toBe(true);
  });

  test("need Silkspear with a crest that it can be used with for `requireSpear`", () => {
    expect(
      canReach(
        { requireSpear: true },
        {
          [ARCHITECT]: 1,
          [SILKSPEAR]: 1,
        },
      ),
    ).toBe(false);
    expect(
      canReach(
        { requireSpear: true },
        {
          [HUNTER]: 1,
          [SILKSPEAR]: 1,
        },
      ),
    ).toBe(true);
  });
});

describe("nodes and locations", () => {
  test("nodes that only lead to each other are not reachable", () => {
    const rooms = { room: [NODE_B] };
    const loop = [[{ allOf: [NODE_B] }], [{ allOf: [NODE_A] }]];
    expect(
      solve(
        {
          rooms,
          rules: loop,
        },
        {},
      ).isRoomReachable("room"),
    ).toBe(false);

    const loopWithEntry = [
      [{ allOf: [NODE_B] }, { allOf: [KEY] }],
      [{ allOf: [NODE_A] }],
    ];
    expect(
      solve(
        {
          rooms,
          rules: loopWithEntry,
        },
        { [KEY]: 1 },
      ).isRoomReachable("room"),
    ).toBe(true);
  });

  test("a node can need a location that depends on another node", () => {
    const logic = {
      locations: {
        chest: [{ allOf: [NODE_B] }],
      },
      rooms: {
        room: [NODE_A],
      },
      rules: [[{ requiredLocations: ["chest"] }], [{ allOf: [KEY] }]],
    };
    expect(solve(logic, {}).isRoomReachable("room")).toBe(false);
    expect(solve(logic, { [KEY]: 1 }).isRoomReachable("room")).toBe(true);
  });

  test("locations that need each other are not reachable", () => {
    const locations = {
      a: [{ requiredLocations: ["b"] }],
      b: [{ requiredLocations: ["a"] }],
    };
    expect(solve({ locations }, {}).isLocationReachable("a")).toBe(false);
  });

  test("a room can always be reachable, or unknown to the logic", () => {
    const solver = solve(
      {
        rooms: {
          start: [ALWAYS],
        },
      },
      {},
    );
    expect(solver.isRoomReachable("start")).toBe(true);
    expect(solver.isRoomReachable("other")).toBeUndefined();
  });
});
