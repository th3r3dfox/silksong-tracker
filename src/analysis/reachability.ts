// Works out which items cannot be reached yet with what the save has, using the items that each
// item requires and the logic of the Silksong Archipelago Randomizer (compiled by
// "scripts/compile-logic.ts").

import { z } from "zod";
import logicJSON from "../data/logic/compiled.json" with { type: "json" };
import leavesJSON from "../data/logic/leaves.json" with { type: "json" };
import locationsJSON from "../data/logic/locations.json" with { type: "json" };
import type { Item } from "../types/Item.ts";
import type { SaveAnalysis } from "./analyze-save.ts";
import { isKeyObtained } from "./analyze-save.ts";
import { getItemKey, getItemScene, UNIQUE_ITEMS } from "./items.ts";
import type {
  BaseLeaf,
  CompiledLogic,
  Leaf,
  LocationMap,
} from "./logic-schema.ts";
import { leafSchema, locationMapSchema } from "./logic-schema.ts";
import type { IndexedLogic } from "./logic-solver.ts";
import { indexLogic, LogicSolver } from "./logic-solver.ts";
import type { SaveContext } from "./save-context.ts";
import {
  getCollectableAmount,
  getPlayerValue,
  isSceneBoolSet,
  isToolUnlocked,
  toNumber,
} from "./save-context.ts";

/** Everything that reachability is worked out from. */
interface ReachabilityData {
  readonly logic: IndexedLogic;
  /** How to read each leaf of the logic from a save, in the order of the leaves of the logic. */
  readonly leaves: readonly Leaf[];
  readonly locations: LocationMap;
  readonly items: readonly Item[];
}

/** Returns the leaves that the logic names, in its order. Throws if one has no entry. */
export function getLogicLeaves(
  logic: CompiledLogic,
  leaves: Readonly<Partial<Record<string, Leaf>>>,
): readonly Leaf[] {
  return logic.leaves.map((name) => {
    const leaf = leaves[name];
    if (leaf === undefined) {
      throw new Error(
        `The logic leaf "${name}" has no entry in "src/data/logic/leaves.json".`,
      );
    }
    return leaf;
  });
}

// Checked by a test instead of here, since validating this much data is slow.
const LOGIC = logicJSON as unknown as CompiledLogic;

const DATA = {
  items: UNIQUE_ITEMS,
  leaves: getLogicLeaves(
    LOGIC,
    z.record(z.string(), leafSchema).parse(leavesJSON),
  ),
  locations: locationMapSchema.parse(locationsJSON),
  logic: indexLogic(LOGIC),
} as const;

/** Everything the logic needs to know about a save. */
interface ReachabilityInput extends Pick<SaveAnalysis, "items" | "mode"> {
  /** Undefined when the analysis comes from manual marks without a loaded save. */
  readonly save: SaveContext | undefined;
}

const slotsSchema = z.array(z.looseObject({ IsUnlocked: z.boolean() }));

/** The slots of a crest, or none if the crest is not unlocked. */
function getCrestSlots(
  save: SaveContext,
  crest: string,
): ReadonlyArray<{ IsUnlocked: boolean }> {
  const data = save.crests.get(crest);
  if (data?.["IsUnlocked"] !== true) {
    return [];
  }
  const slots = slotsSchema.safeParse(data["Slots"]);
  return slots.success ? slots.data : [];
}

function getBaseLeafCount(leaf: BaseLeaf, input: ReachabilityInput): number {
  switch (leaf.kind) {
    case "items": {
      return leaf.items.filter((key) => isKeyObtained(input.items, key)).length;
    }

    case "mode": {
      return (input.mode ?? "normal") === leaf.mode ? 1 : 0;
    }

    case "value": {
      return leaf.value ? 1 : 0;
    }

    default: {
      // Without a save (manual mode only), what only a save can tell is assumed to be had, so that
      // nothing is shown as out of reach because of it.
      return input.save === undefined
        ? Infinity
        : getSaveLeafCount(leaf, input.save);
    }
  }
}

function getSaveLeafCount(
  leaf: Exclude<BaseLeaf, { kind: "items" | "mode" | "value" }>,
  save: SaveContext,
): number {
  switch (leaf.kind) {
    case "playerDataBool": {
      return getPlayerValue(save, leaf.playerDataBool) === true ? 1 : 0;
    }

    case "playerDataInt": {
      const value = toNumber(getPlayerValue(save, leaf.playerDataInt));
      return Math.max(0, value + (leaf.offset ?? 0));
    }

    case "playerDataNotIn": {
      const value = getPlayerValue(save, leaf.playerDataNotIn.field);
      return value === undefined
        || leaf.playerDataNotIn.values.some((excluded) => excluded === value)
        ? 0
        : 1;
    }

    case "collectable": {
      return Math.max(0, getCollectableAmount(save, leaf.collectable) ?? 0);
    }

    case "tool": {
      return isToolUnlocked(save, leaf.tool) ? 1 : 0;
    }

    case "sceneBool": {
      return isSceneBoolSet(save, leaf.sceneBool.scene, leaf.sceneBool.id)
        ? 1
        : 0;
    }

    case "crestSlot": {
      const slot = getCrestSlots(save, leaf.crestSlot.crest)[
        leaf.crestSlot.slotIndex
      ];
      return slot?.IsUnlocked === true ? 1 : 0;
    }

    case "crestSlotCount": {
      return leaf.crestSlotCount.reduce(
        (sum, crest) =>
          sum
          + getCrestSlots(save, crest).filter((slot) => slot.IsUnlocked).length,
        0,
      );
    }
  }
}

function getLeafCount(leaf: Leaf, input: ReachabilityInput): number {
  if (leaf.kind === "anyOf") {
    return Math.max(
      0,
      ...leaf.anyOf.map((member) => {
        const count = getBaseLeafCount(member, input);
        return member.scale !== undefined && count > 0 ? member.scale : count;
      }),
    );
  }
  return getBaseLeafCount(leaf, input);
}

/**
 * Returns the keys of the items that are not obtained and that cannot be reached with what the save
 * has: because an item that they require is missing, or because the logic says so. Items that
 * neither require anything nor are known to the logic are never included.
 */
export function findOutOfReachKeys(
  data: ReachabilityData,
  { mode, items }: SaveAnalysis,
  save: SaveContext | undefined,
): ReadonlySet<string> {
  const input = {
    items,
    mode,
    save,
  };
  const counts = data.leaves.map((leaf) => getLeafCount(leaf, input));
  const solver = new LogicSolver(data.logic, counts);
  const { logic } = data.logic;
  const outOfReach = new Set<string>();

  for (const item of data.items) {
    const key = getItemKey(item);
    if (isKeyObtained(items, key)) {
      continue;
    }

    if (
      item.requires?.some((required) => !isKeyObtained(items, required))
      === true
    ) {
      outOfReach.add(key);
      continue;
    }

    const locations = data.locations[key]?.filter(
      (name) => name in logic.locations,
    );
    if (locations !== undefined && locations.length > 0) {
      if (locations.every((name) => !solver.isLocationReachable(name))) {
        outOfReach.add(key);
      }
      continue;
    }

    const scene = getItemScene(item);
    if (scene !== undefined && solver.isRoomReachable(scene) === false) {
      outOfReach.add(key);
    }
  }

  return outOfReach;
}

/** `findOutOfReachKeys` with the logic of the game. */
export function getOutOfReachItemKeys(
  analysis: SaveAnalysis,
  save: SaveContext | undefined,
): ReadonlySet<string> {
  return findOutOfReachKeys(DATA, analysis, save);
}
