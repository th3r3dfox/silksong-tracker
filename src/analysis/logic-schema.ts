// The format of the files in "src/data/logic". "compiled.json" is written by
// "scripts/compile-logic.ts" and read by "reachability.ts".

import { z } from "zod";
import { MODES } from "../types/Mode.ts";

const symbolsSchema = z.array(z.int()).readonly();
export const stringsSchema = z.array(z.string()).readonly();

/** The randomizer locations of each tracker item, by item key. */
export const locationMapSchema = z.record(z.string(), stringsSchema).readonly();

export type LocationMap = z.infer<typeof locationMapSchema>;

const countSchema = z.tuple([symbolsSchema, z.int()]).readonly();

const alternativeSchema = z
  .object({
    /** Symbols that must all be met. */
    allOf: symbolsSchema.optional(),
    /** Symbols of which at least `minimumAnyOf` must be met. */
    anyOf: symbolsSchema.optional(),
    /** Leaves whose summed counts must reach a minimum. */
    itemCounts: z.array(countSchema).readonly().optional(),
    /** How many symbols of `anyOf` must be met (default 1). */
    minimumAnyOf: z.int().optional(),
    /** Requires any crest. */
    requireCrest: z.literal(true).optional(),
    /** Locations that must be reachable. */
    requiredLocations: stringsSchema.optional(),
    /** Requires Silkspear with a crest that it can be used with. */
    requireSpear: z.literal(true).optional(),
  })
  .readonly();

export type CompiledAlternative = z.infer<typeof alternativeSchema>;

const alternativesSchema = z.array(alternativeSchema).readonly();

export const logicSchema = z
  .object({
    crestLeaves: symbolsSchema,
    crestRequiredLeaves: symbolsSchema,
    leaves: stringsSchema,
    locations: z.record(z.string(), alternativesSchema).readonly(),
    /** The room nodes of each scene. -1 stands for a node that is always reachable. */
    rooms: z.record(z.string(), symbolsSchema).readonly(),
    rules: z.array(alternativesSchema).readonly(),
    /** The crests that Silkspear can be used with. */
    silkspearCrestLeaves: symbolsSchema,
    silkspearLeaf: z.int(),
    /** Where the logic comes from, for credit. */
    source: z.string(),
  })
  .readonly();

export type CompiledLogic = z.infer<typeof logicSchema>;

const fieldValueSchema = z.union([z.string(), z.number()]);
const fieldValuesSchema = z.strictObject({
  field: z.string(),
  values: z.array(fieldValueSchema).readonly(),
});
const sceneFlagSchema = z.strictObject({
  id: z.string(),
  scene: z.string(),
});
const crestSlotSchema = z.strictObject({
  crest: z.string(),
  slotIndex: z.int(),
});

/**
 * Adds the kind of a leaf, which the JSON leaves out, so that a leaf can be read with a switch. The
 * leaves are written by hand, so an unknown key is an error instead of being dropped.
 */
function leafKind<const K extends string, S extends z.ZodRawShape>(
  kind: K,
  shape: S,
) {
  return z.strictObject(shape).transform((leaf) => ({
    ...leaf,
    kind,
  }));
}

/** Every kind of leaf other than "anyOf", each with the keys of `extra` too. */
function baseLeafUnion<E extends z.ZodRawShape>(extra: E) {
  return z.union([
    /** The number of these tracker items, by item key, that count as obtained. */
    leafKind("items", {
      ...extra,
      items: stringsSchema,
    }),
    leafKind("playerDataBool", {
      ...extra,
      playerDataBool: z.string(),
    }),
    leafKind("playerDataInt", {
      ...extra,
      offset: z.int().optional(),
      playerDataInt: z.string(),
    }),
    /** 1 unless the player data field has one of these values. */
    leafKind("playerDataNotIn", {
      ...extra,
      playerDataNotIn: fieldValuesSchema,
    }),
    /** The amount of a collectable held. */
    leafKind("collectable", {
      ...extra,
      collectable: z.string(),
    }),
    leafKind("tool", {
      ...extra,
      tool: z.string(),
    }),
    leafKind("sceneBool", {
      ...extra,
      sceneBool: sceneFlagSchema,
    }),
    /** Whether a slot of an unlocked crest is unlocked. */
    leafKind("crestSlot", {
      ...extra,
      crestSlot: crestSlotSchema,
    }),
    /** The number of unlocked slots of these crests (the unlocked ones). */
    leafKind("crestSlotCount", {
      ...extra,
      crestSlotCount: stringsSchema,
    }),
    leafKind("mode", {
      ...extra,
      mode: z.enum(MODES),
    }),
    leafKind("value", {
      ...extra,
      value: z.boolean(),
    }),
  ]);
}

const baseLeafSchema = baseLeafUnion({});

export type BaseLeaf = z.infer<typeof baseLeafSchema>;

/** "scale" is the count that a met member stands for, instead of its own count. */
const anyOfMemberSchema = baseLeafUnion({ scale: z.int().optional() });

export const leafSchema = z.union([
  baseLeafSchema,
  leafKind("anyOf", { anyOf: z.array(anyOfMemberSchema).readonly() }),
]);

export type Leaf = z.infer<typeof leafSchema>;
