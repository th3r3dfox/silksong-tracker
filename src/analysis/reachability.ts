import type { ReadonlyRecord } from "complete-common";
import { z } from "zod";
import logicJSON from "../data/logic/compiled.json" with { type: "json" };
import leavesJSON from "../data/logic/leaves.json" with { type: "json" };
import locationsJSON from "../data/logic/locations.json" with { type: "json" };
import type { Item } from "../types/Item.ts";
import type { Mode } from "../types/Mode.ts";
import type { SaveAnalysis } from "./analyze-save.ts";
import type { ItemResult } from "./evaluate-item.ts";
import { ALL_ITEMS, getItemKey, getItemScene } from "./items.ts";
import type { Alternative, BaseLeaf, Leaf } from "./logic-schema.ts";
import { leafSchema, logicSchema, stringsSchema } from "./logic-schema.ts";
import type { SaveContext } from "./save-context.ts";
import {
  getCollectableAmount,
  getPlayerValue,
  isSceneBoolSet,
  isToolUnlocked,
} from "./save-context.ts";

/**
 * Works out which items cannot be reached yet with what the save has, using the logic of the
 * Silksong Archipelago Randomizer (compiled by "scripts/compile-logic.ts").
 */

const LOGIC = logicSchema.parse(logicJSON);
const LEAVES = z.record(z.string(), leafSchema).parse(leavesJSON);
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
  readonly save: SaveContext | undefined;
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
      return leaf.items.filter((id) => isDone(input.items, id)).length;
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
      const value = getPlayerValue(save, leaf.playerDataInt);
      return typeof value === "number"
        ? Math.max(0, value + (leaf.offset ?? 0))
        : 0;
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
 * For each node, the rules that must be checked again when it becomes reachable: the rules that
 * name it, and every rule that needs a location, since a location can depend on any node.
 */
const RULE_DEPENDENTS: ReadonlyArray<readonly number[]> = (() => {
  const dependents = LOGIC.rules.map(() => new Set<number>());
  const locationRules: number[] = [];
  for (const [ruleIndex, alternatives] of LOGIC.rules.entries()) {
    for (const alternative of alternatives) {
      if (alternative.r !== undefined) {
        locationRules.push(ruleIndex);
      }
      const symbols = [...(alternative.a ?? []), ...(alternative.o ?? [])];
      for (const symbol of symbols) {
        dependents[symbol - LOGIC.leaves.length]?.add(ruleIndex);
      }
    }
  }
  return dependents.map((rules) => [...rules, ...locationRules]);
})();

class Solver {
  private readonly counts: readonly number[];
  private readonly nodeValues: boolean[];
  private readonly hasCrest: boolean;
  private readonly hasSpear: boolean;
  private readonly crestRequired: ReadonlySet<number>;
  private readonly reachableLocations = new Map<string, boolean>();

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

    // The least fixed point: every rule is checked once, then only the rules that depend on a node
    // that has just been marked are checked again.
    const queue = LOGIC.rules.map((_alternatives, index) => index);
    const queued = LOGIC.rules.map(() => true);
    for (let index = queue.pop(); index !== undefined; index = queue.pop()) {
      queued[index] = false;
      const alternatives = LOGIC.rules[index] ?? [];
      if (
        this.nodeValues[index] === true
        || alternatives.every((alternative) => !this.isMet(alternative, []))
      ) {
        continue;
      }

      this.nodeValues[index] = true;
      const dependents = RULE_DEPENDENTS[index] ?? [];
      for (const dependent of dependents) {
        if (queued[dependent] === true || this.nodeValues[dependent] === true) {
          continue;
        }

        queued[dependent] = true;
        queue.push(dependent);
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
    const countsMet = (alternative.c ?? []).every(
      ([symbols, minimum]) =>
        symbols.reduce((sum, symbol) => sum + this.getCount(symbol), 0)
        >= minimum,
    );
    return (
      countsMet
      && (alternative.r ?? []).every((name) =>
        this.checkLocation(name, locationStack),
      )
    );
  }

  private checkLocation(
    name: string,
    locationStack: readonly string[],
  ): boolean {
    if (locationStack.includes(name)) {
      return false;
    }
    const alternatives = LOGIC.locations[name] ?? [];
    const stack = [...locationStack, name];
    return alternatives.some((alternative) => this.isMet(alternative, stack));
  }

  /** Only called once the nodes are solved, so the result can be cached. */
  isLocationReachable(name: string): boolean {
    let reachable = this.reachableLocations.get(name);
    if (reachable === undefined) {
      reachable = this.checkLocation(name, []);
      this.reachableLocations.set(name, reachable);
    }
    return reachable;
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

    const scene = getItemScene(item);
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
