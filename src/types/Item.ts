// The schema of the data files. The item types and "src/data/data.schema.json" are both generated
// from it (the latter by "scripts/generate-schema.ts").

import { z } from "zod";
import { ACTS } from "./Act.ts";

const url = z.string().regex(/^https?:\/\/[^\s%]+$/v);

const mapViewer = z
  .strictObject({
    /** Defaults to the world map. */
    src: z.string().optional(),
    x: z.number(),
    y: z.number(),
  })
  .readonly();

const itemBase = {
  act: z.literal(ACTS),

  /**
   * The area of an item whose scene is not in the Rooms list, worked out from the room that
   * contains its map pin.
   */
  area: z.string().optional(),

  /** Overrides the completion percentage of the category (e.g. 0 for starting items). */
  completionPercent: z.number().optional(),

  description: z.string(),
  group: z.string().min(1).optional(),
  icon: z.string().min(1),
  id: z.string(),
  label: z.string(),
  link: url,

  /** The map filter of the item. Items with a category and a map position get a pin. */
  mapCategory: z.string().min(1).optional(),

  mapViewer: mapViewer.optional(),
  missable: z.boolean().optional(),
  mode: z.literal(["normal", "steel"]).optional(),

  /** Only one item of its group can be obtained. */
  unobtainable: z.boolean().optional(),
};

/** Where an item is bought, for upgrades and quills. */
const purchase = {
  cost: z.string().optional(),
  obtain: z.string().optional(),
};

const flagCheck = z.strictObject({
  flag: z.string(),
  type: z.literal("flag"),
});

/** A flag that counts as set when it is at least 1. */
const flagIntCheck = z.strictObject({
  flag: z.string(),
  type: z.literal("flagInt"),
});

const sceneBoolCheck = z.strictObject({
  flag: z.string(),
  scene: z.string(),
  type: z.literal("sceneBool"),
});

const sceneVisitedCheck = z.strictObject({
  scene: z.string(),
  type: z.literal("sceneVisited"),
});

/** A number that must reach a level (e.g. needle upgrades). */
const levelCheck = z.strictObject({
  flag: z.string(),
  required: z.int(),
  type: z.literal("level"),
});

const itemCheck = z
  .discriminatedUnion("type", [
    flagCheck,
    flagIntCheck,
    sceneBoolCheck,
    sceneVisitedCheck,
    levelCheck,
  ])
  .readonly();

const secrets = z.array(z.string()).readonly();

const sceneVisitedItem = sceneVisitedCheck.extend({
  ...itemBase,

  /** IDs of the secret areas ("Remasker" objects) inside this room. */
  secrets: secrets.optional(),
});

const anyOfItem = z.strictObject({
  ...itemBase,
  anyOf: z.array(itemCheck).readonly(),
  type: z.literal("anyOf"),
});

/** Breakable rosary rock, stored in the "geoRocks" scene list (0 hits left means broken). */
const geoRockItem = z.strictObject({
  ...itemBase,
  flag: z.string(),
  scene: z.string(),
  type: z.literal("geoRock"),
});

/** Scene integer within a range (e.g. hanging rosary strings, where -1 means untouched). */
const sceneIntItem = z.strictObject({
  ...itemBase,
  flag: z.string(),

  /** Maximum value that counts as done (e.g. shell shard fossils count down to 0). */
  maximum: z.int().optional(),

  /** Minimum value that counts as done. */
  required: z.int().optional(),

  scene: z.string(),
  type: z.literal("sceneInt"),
});

const toolItem = z.strictObject({
  ...itemBase,
  flag: z.string(),
  type: z.literal("tool"),

  /** The ID of the tool that this one replaces. */
  upgradeOf: z.string().optional(),
});

/** We deliberately use the Australian spelling to align with Team Cherry. */
const collectableItem = z.strictObject({
  ...itemBase,
  flag: z.string(),
  type: z.literal("collectable"),
  use: z.string().optional(),
});

const quillItem = z.strictObject({
  ...itemBase,
  ...purchase,
  flag: z.string(),

  /** The value of the quill flag when this quill is owned. */
  required: z.int(),

  type: z.literal("quill"),
});

const questItem = z.strictObject({
  ...itemBase,
  flag: z.string(),
  type: z.literal("quest"),
});

const keyFlags = z.array(z.string()).readonly();

/** Obtained when any of the flags is set. */
const keyItem = z.strictObject({
  ...itemBase,
  flag: z.string().optional(),
  flags: keyFlags.optional(),
  type: z.literal("key"),
});

const journalItem = z.strictObject({
  ...itemBase,
  flag: z.string(),
  hornetDescription: z.string().optional(),

  /** A link to the location on an external map. */
  map: url.optional(),

  required: z.int().min(1),
  type: z.literal("journal"),
});

const relicItem = z.strictObject({
  ...itemBase,
  flag: z.string(),
  scene: z.string().optional(),
  type: z.literal("relic"),
});

const materiumItem = z.strictObject({
  ...itemBase,
  flag: z.string(),
  type: z.literal("materium"),
});

/** Collected from a scene, then deposited (which sets the related flag). */
const deviceItem = z.strictObject({
  ...itemBase,
  flag: z.string(),
  relatedFlag: z.string(),
  scene: z.string(),
  type: z.literal("device"),
});

const bossItem = z.strictObject({
  ...itemBase,
  flag: z.string(),
  type: z.literal("boss"),
});

export const itemSchema = z
  .discriminatedUnion("type", [
    flagCheck.extend(itemBase),
    flagIntCheck.extend(itemBase),
    levelCheck.extend({
      ...itemBase,
      ...purchase,
    }),
    sceneBoolCheck.extend(itemBase),
    sceneVisitedItem,
    anyOfItem,
    geoRockItem,
    sceneIntItem,
    toolItem,
    collectableItem,
    quillItem,
    questItem,
    keyItem,
    journalItem,
    relicItem,
    materiumItem,
    deviceItem,
    bossItem,
  ])
  .readonly();

export type Item = z.infer<typeof itemSchema>;
