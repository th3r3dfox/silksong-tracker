import type { ReadonlyRecord } from "complete-common";
import { z } from "zod";
import logicJSON from "../data/logic/compiled.json" with { type: "json" };
import leavesJSON from "../data/logic/leaves.json" with { type: "json" };
import locationsJSON from "../data/logic/locations.json" with { type: "json" };
import type { SilksongSave } from "../save-parser.ts";
import type { Item } from "../types/Item.ts";
import type { Mode } from "../types/Mode.ts";
import type { SaveAnalysis } from "./analyze-save.ts";
import type { ItemResult } from "./evaluate-item.ts";
import { ALL_ITEMS, getItemKey } from "./items.ts";

/**
 * Works out which items cannot be reached yet with what the save has, using the logic of the
 * Silksong Archipelago Randomizer (compiled by "scripts/compile-logic.ts").
 */

const symbolsSchema = z.array(z.int()).readonly();
const stringsSchema = z.array(z.string()).readonly();
const countSchema = z.tuple([symbolsSchema, z.int()]).readonly();

const alternativeSchema = z.object({
  /** Symbols that must all be met. */
  a: symbolsSchema.optional(),
  /** Leaves whose summed counts must reach a minimum. */
  c: z.array(countSchema).readonly().optional(),
  /** Requires any crest. */
  k: z.literal(1).optional(),
  /** How many symbols of `o` must be met (default 1). */
  m: z.int().optional(),
  /** Symbols of which at least `m` must be met. */
  o: symbolsSchema.optional(),
  /** Locations that must be reachable. */
  r: stringsSchema.optional(),
  /** Requires Silkspear with a crest other than Architect. */
  s: z.literal(1).optional(),
});

type Alternative = z.infer<typeof alternativeSchema>;

const alternativesSchema = z.array(alternativeSchema).readonly();

const logicSchema = z.object({
  crestLeaves: symbolsSchema,
  crestRequiredLeaves: symbolsSchema,
  leaves: stringsSchema,
  locations: z.record(z.string(), alternativesSchema),
  /** The room nodes of each scene. -1 stands for a node that is always reachable. */
  rooms: z.record(z.string(), symbolsSchema),
  rules: z.array(alternativesSchema).readonly(),
  silkspearLeaf: z.int(),
});

const fieldValueSchema = z.union([z.string(), z.number()]);
const fieldValuesSchema = z.object({
  field: z.string(),
  values: z.array(fieldValueSchema).readonly(),
});
const sceneFlagSchema = z.object({
  id: z.string(),
  scene: z.string(),
});
const crestSlotSchema = z.object({
  crest: z.string(),
  slotIndex: z.int(),
});

const baseLeafSchema = z.union([
  /** The number of these tracker items that count as obtained. */
  z.object({ items: stringsSchema }),
  z.object({ playerDataBool: z.string() }),
  z.object({
    offset: z.int().optional(),
    playerDataInt: z.string(),
  }),
  /** 1 unless the player data field has one of these values. */
  z.object({ playerDataNotIn: fieldValuesSchema }),
  /** The amount of a collectable held. */
  z.object({ collectable: z.string() }),
  z.object({ tool: z.string() }),
  z.object({ sceneBool: sceneFlagSchema }),
  /** Whether a slot of an unlocked crest is unlocked. */
  z.object({ crestSlot: crestSlotSchema }),
  /** The number of unlocked slots of these crests (the unlocked ones). */
  z.object({ crestSlotCount: stringsSchema }),
  z.object({ mode: z.enum(["normal", "steel"]) }),
  z.object({ value: z.boolean() }),
]);

/** "scale" is the count that a met member stands for, instead of its own count. */
const anyOfMemberSchema = z.intersection(
  baseLeafSchema,
  z.object({ scale: z.int().optional() }),
);

const leafSchema = z.union([
  baseLeafSchema,
  z.object({ anyOf: z.array(anyOfMemberSchema).readonly() }),
]);

const leafEntrySchema = z.intersection(
  leafSchema,
  z.object({ evidence: z.string() }),
);

type Leaf = z.infer<typeof leafSchema>;

const LOGIC = logicSchema.parse(logicJSON);
const LEAVES = z.record(z.string(), leafEntrySchema).parse(leavesJSON);
const LOCATIONS = z.record(z.string(), stringsSchema).parse(locationsJSON);

/**
 * Items are found by item key, or by ID when no other item has the same ID. An ID used by more than
 * one item maps to undefined.
 */
const ITEMS_BY_ID: ReadonlyMap<string, Item | undefined> = (() => {
  const map = new Map<string, Item | undefined>();
  for (const item of ALL_ITEMS) {
    map.set(getItemKey(item), item);
    map.set(item.id, map.has(item.id) ? undefined : item);
  }
  return map;
})();

/** Everything the logic needs to know about a save. */
export interface ReachabilityInput {
  readonly items: ReadonlyRecord<string, ItemResult>;
  readonly saveData: SilksongSave | undefined;
  readonly mode: Mode | undefined;
}

function isDone(
  items: ReadonlyRecord<string, ItemResult>,
  id: string,
): boolean {
  const item = ITEMS_BY_ID.get(id);
  if (item === undefined) {
    throw new Error(
      `Unknown item in the logic leaves, or an ID used by more than one item: ${id}`,
    );
  }
  return items[getItemKey(item)]?.countsAsObtained === true;
}

const savedDataEntrySchema = z.object({
  Data: z.record(z.string(), z.unknown()),
  Name: z.string(),
});
const savedDataListSchema = z.object({
  savedData: z.array(savedDataEntrySchema),
});
const slotSchema = z.object({ IsUnlocked: z.boolean() }).loose();
const slotsSchema = z.array(slotSchema);
const sceneBoolSchema = z
  .object({
    ID: z.string(),
    SceneName: z.string(),
    Value: z.unknown(),
  })
  .loose();
const sceneBoolListSchema = z.object({
  serializedList: z.array(sceneBoolSchema),
});

type PlayerData = SilksongSave["playerData"];

function getSavedData(
  playerData: PlayerData | undefined,
  listName: string,
  name: string,
): ReadonlyRecord<string, unknown> | undefined {
  const parsed = savedDataListSchema.safeParse(playerData?.[listName]);
  return parsed.success
    ? parsed.data.savedData.find((entry) => entry.Name === name)?.Data
    : undefined;
}

function getUnlockedSlots(
  playerData: PlayerData | undefined,
  crest: string,
): ReadonlyArray<{ IsUnlocked: boolean }> {
  const data = getSavedData(playerData, "ToolEquips", crest);
  if (data?.["IsUnlocked"] !== true) {
    return [];
  }
  const slots = slotsSchema.safeParse(data["Slots"]);
  return slots.success ? slots.data : [];
}

function getBaseLeafCount(
  leaf: z.infer<typeof baseLeafSchema>,
  input: ReachabilityInput,
): number {
  if ("items" in leaf) {
    return leaf.items.filter((id) => isDone(input.items, id)).length;
  }
  if ("mode" in leaf) {
    return (input.mode ?? "normal") === leaf.mode ? 1 : 0;
  }
  if ("value" in leaf) {
    return leaf.value ? 1 : 0;
  }
  // Without a save (manual mode only), what only a save can tell is assumed to be had, so that
  // nothing is shown as out of reach because of it.
  const playerData = input.saveData?.playerData;
  if (playerData === undefined) {
    return Infinity;
  }
  if ("playerDataBool" in leaf) {
    return playerData[leaf.playerDataBool] === true ? 1 : 0;
  }
  if ("playerDataInt" in leaf) {
    const value = playerData[leaf.playerDataInt];
    return typeof value === "number"
      ? Math.max(0, value + (leaf.offset ?? 0))
      : 0;
  }
  if ("playerDataNotIn" in leaf) {
    const value = playerData[leaf.playerDataNotIn.field];
    return value === undefined
      || leaf.playerDataNotIn.values.some((excluded) => excluded === value)
      ? 0
      : 1;
  }
  if ("collectable" in leaf) {
    const amount = getSavedData(playerData, "Collectables", leaf.collectable)?.[
      "Amount"
    ];
    return typeof amount === "number" ? Math.max(0, amount) : 0;
  }
  if ("tool" in leaf) {
    return getSavedData(playerData, "Tools", leaf.tool)?.["IsUnlocked"] === true
      ? 1
      : 0;
  }
  if ("sceneBool" in leaf) {
    const list = sceneBoolListSchema.safeParse(
      input.saveData?.sceneData.persistentBools,
    );
    return list.success
      && list.data.serializedList.some(
        (entry) =>
          entry.SceneName === leaf.sceneBool.scene
          && entry.ID === leaf.sceneBool.id
          && entry.Value === true,
      )
      ? 1
      : 0;
  }
  if ("crestSlot" in leaf) {
    const slot = getUnlockedSlots(playerData, leaf.crestSlot.crest)[
      leaf.crestSlot.slotIndex
    ];
    return slot?.IsUnlocked === true ? 1 : 0;
  }
  return "crestSlotCount" in leaf
    ? leaf.crestSlotCount.reduce(
        (sum, crest) =>
          sum
          + getUnlockedSlots(playerData, crest).filter(
            (slot) => slot.IsUnlocked,
          ).length,
        0,
      )
    : 0;
}

function getLeafCount(leaf: Leaf, input: ReachabilityInput): number {
  if ("anyOf" in leaf) {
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

class Solver {
  private readonly counts: readonly number[];
  private readonly nodeValues: boolean[];
  private readonly hasCrest: boolean;
  private readonly hasSpear: boolean;
  private readonly crestRequired: ReadonlySet<number>;

  constructor(input: ReachabilityInput) {
    this.counts = LOGIC.leaves.map((name) => {
      const leaf = LEAVES[name];
      if (leaf === undefined) {
        throw new Error(
          `The logic leaf "${name}" has no entry in "src/data/logic/leaves.json".`,
        );
      }
      return getLeafCount(leaf, input);
    });
    this.hasCrest = LOGIC.crestLeaves.some(
      (symbol) => this.getCount(symbol) > 0,
    );
    this.hasSpear =
      this.getCount(LOGIC.silkspearLeaf) > 0
      && LOGIC.crestLeaves.some(
        (symbol) =>
          LOGIC.leaves[symbol] !== "Crest: Architect"
          && this.getCount(symbol) > 0,
      );
    this.crestRequired = new Set(LOGIC.crestRequiredLeaves);
    this.nodeValues = LOGIC.rules.map(() => false);

    // The least fixed point: keep marking nodes until nothing changes.
    let changed = true;
    while (changed) {
      changed = false;
      for (const [index, alternatives] of LOGIC.rules.entries()) {
        if (
          this.nodeValues[index] === true
          || alternatives.every((alternative) => !this.isMet(alternative, []))
        ) {
          continue;
        }

        this.nodeValues[index] = true;
        changed = true;
      }
    }
  }

  private getCount(symbol: number): number {
    return this.counts[symbol] ?? 0;
  }

  private has(symbol: number): boolean {
    if (symbol < 0) {
      return true;
    }
    if (symbol >= LOGIC.leaves.length) {
      return this.nodeValues[symbol - LOGIC.leaves.length] === true;
    }
    return (
      this.getCount(symbol) > 0
      && (this.hasCrest || !this.crestRequired.has(symbol))
    );
  }

  private isMet(
    alternative: Alternative,
    locationStack: readonly string[],
  ): boolean {
    if (alternative.k === 1 && !this.hasCrest) {
      return false;
    }
    if (alternative.s === 1 && !this.hasSpear) {
      return false;
    }
    if (alternative.a?.some((symbol) => !this.has(symbol)) === true) {
      return false;
    }
    if (alternative.o !== undefined || alternative.m !== undefined) {
      const met = (alternative.o ?? []).filter((symbol) =>
        this.has(symbol),
      ).length;
      if (met < (alternative.m ?? 1)) {
        return false;
      }
    }
    return alternative.c?.some(
      ([symbols, minimum]) =>
        symbols.reduce((sum, symbol) => sum + this.getCount(symbol), 0)
        < minimum,
    ) === true
      ? false
      : (alternative.r?.every((name) =>
          this.isLocationReachable(name, locationStack),
        ) ?? true);
  }

  isLocationReachable(
    name: string,
    locationStack: readonly string[] = [],
  ): boolean {
    if (locationStack.includes(name)) {
      return false;
    }
    const alternatives = LOGIC.locations[name] ?? [];
    const stack = [...locationStack, name];
    return alternatives.some((alternative) => this.isMet(alternative, stack));
  }

  isRoomReachable(scene: string): boolean | undefined {
    const nodes = LOGIC.rooms[scene];
    return nodes === undefined
      ? undefined
      : nodes.some((symbol) => this.has(symbol));
  }
}

/**
 * Returns the keys of the items that are not obtained and that the logic says cannot be reached
 * with what the save has. Items that the logic knows nothing about are never included.
 */
export function getOutOfReachItemKeys(
  input: ReachabilityInput,
): ReadonlySet<string> {
  const solver = new Solver(input);
  const outOfReach = new Set<string>();

  for (const item of ALL_ITEMS) {
    const key = getItemKey(item);
    if (input.items[key]?.countsAsObtained === true || outOfReach.has(key)) {
      continue;
    }

    const locations = (LOCATIONS[key] ?? LOCATIONS[item.id])?.filter(
      (name) => name in LOGIC.locations,
    );
    if (locations !== undefined && locations.length > 0) {
      if (locations.every((name) => !solver.isLocationReachable(name))) {
        outOfReach.add(key);
      }
      continue;
    }

    const scene = "scene" in item ? item.scene : undefined;
    if (scene !== undefined && solver.isRoomReachable(scene) === false) {
      outOfReach.add(key);
    }
  }

  return outOfReach;
}

const outOfReachCache = new WeakMap<SaveAnalysis, ReadonlySet<string>>();

/** `getOutOfReachItemKeys` for an analysis, computed once per analysis. */
export function getOutOfReachItemKeysIn(
  analysis: SaveAnalysis,
): ReadonlySet<string> {
  let keys = outOfReachCache.get(analysis);
  if (keys === undefined) {
    keys = getOutOfReachItemKeys(analysis);
    outOfReachCache.set(analysis, keys);
  }
  return keys;
}
