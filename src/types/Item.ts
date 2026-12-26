// The schema of the data files. The item types and "src/data/data.schema.json" are both generated
// from it (the latter by "scripts/generate-schema.ts").

import { z } from "zod";
import { OTHER_WORLD_MAPS } from "../asset-paths.ts";
import { ACTS } from "./Act.ts";
import { MODES } from "./Mode.ts";

const url = z.string().regex(/^https?:\/\/[^\s%]+$/v);

const mapViewer = z
  .strictObject({
    /** The map that the position is on. Defaults to the Act 3 map. */
    map: z.literal(OTHER_WORLD_MAPS).optional(),
    x: z.number(),
    y: z.number(),
  })
  .readonly();

/** Where an item is on a map, as a fraction of the map's size. */
export type MapPosition = z.infer<typeof mapViewer>;

const itemBase = {
  act: z.literal(ACTS),

  /**
   * The area of an item whose scene is not in the Rooms list, worked out from the room that
   * contains its map pin.
   */
  area: z.string().optional(),

  /** Overrides the completion percentage of the category (e.g. 0 for starting items). */
  completionPercent: z.number().optional(),

  /** An extra image in the bottom right corner of the card. */
  cornerIcon: z.string().min(1).optional(),

  description: z.string(),
  /** Only one item of a group can be obtained. */
  group: z.string().min(1).optional(),
  icon: z.string().min(1),
  id: z.string(),
  label: z.string(),
  link: url,

  /** The map filter of the item. Items with a category and a map position get a pin. */
  mapCategory: z.string().min(1).optional(),

  mapViewer: mapViewer.optional(),
  missable: z.boolean().optional(),
  mode: z.literal(MODES).optional(),

  /**
   * The keys of the items that are needed to get this one, such as the lure that a reelbug bites
   * (e.g. "flag:lure-lava"). The item is out of reach while any of them is missing.
   */
  requires: z.array(z.string().min(1)).min(1).readonly().optional(),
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

/** An item that is carried in the inventory. Its amount goes back to 0 when it is used up. */
const collectableCheck = z.strictObject({
  flag: z.string(),
  type: z.literal("collectable"),
});

/** A wish that has been completed. */
const questCheck = z.strictObject({
  flag: z.string(),
  type: z.literal("quest"),
});

/** A wish that has been accepted, whether or not it has been completed. */
const questAcceptedCheck = z.strictObject({
  flag: z.string(),
  type: z.literal("questAccepted"),
});

const itemCheck = z
  .discriminatedUnion("type", [
    flagCheck,
    flagIntCheck,
    sceneBoolCheck,
    sceneVisitedCheck,
    levelCheck,
    collectableCheck,
    questCheck,
    questAcceptedCheck,
  ])
  .readonly();

/** A position in a room or an image, as a fraction of its size from the top left. */
const fraction = z.number().min(0).max(1);

const roomPosition = z
  .strictObject({
    x: fraction,
    y: fraction,
  })
  .readonly();

const secretArea = z
  .strictObject({
    /** The ID of the "Remasker" objects of the area, which the save stores. */
    id: z.string(),

    /** Only set when the area does not exist in the other game mode. */
    mode: z.literal(MODES).optional(),

    /** Where each object with this ID is in the room. Revealing one reveals all of them. */
    positions: z.array(roomPosition).min(1).readonly(),
  })
  .readonly();

/** A secret area of a room. */
export type SecretArea = z.infer<typeof secretArea>;

const imageArea = z
  .strictObject({
    height: z.number().positive(),
    width: z.number().positive(),
    x: z.number(),
    y: z.number(),
  })
  .readonly();

/** The part of an image that a room covers, as fractions of the image's size. */
export type ImageArea = z.infer<typeof imageArea>;

const sceneVisitedItem = sceneVisitedCheck.extend({
  ...itemBase,

  /**
   * The part of the icon that the room covers, the same way the game places its compass on the map.
   * Only set when the icon is the room's own map piece, so that secret areas can be marked on it.
   */
  iconRoomArea: imageArea.optional(),

  secrets: z.array(secretArea).readonly().optional(),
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

  /** A value that does not count as done (e.g. 0 before a shell bench is hit from either side). */
  notEqual: z.int().optional(),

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
});

const quillItem = z.strictObject({
  ...itemBase,
  ...purchase,
  flag: z.string(),

  /** The value of the quill flag when this quill is owned. */
  required: z.int(),

  type: z.literal("quill"),
});

/** A choice stored as a number (e.g. the colour of the Bellhome). */
const flagValueItem = z.strictObject({
  ...itemBase,
  flag: z.string(),

  /** The value of the flag when this choice was made. */
  required: z.int(),

  type: z.literal("flagValue"),
});

/** A score that must be reached (e.g. in the games of the Flea Festival). */
const highScoreItem = z.strictObject({
  ...itemBase,
  flag: z.string(),
  required: z.int().min(1),
  type: z.literal("highScore"),
});

const questItem = z.strictObject({
  ...itemBase,
  flag: z.string(),
  type: z.literal("quest"),
});

const journalItem = z.strictObject({
  ...itemBase,
  flag: z.string(),
  hornetDescription: z.string().min(1).optional(),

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

/** Done once deposited with Saltservant Scratch, and counted once caught. */
const reelbugItem = z.strictObject({
  ...itemBase,
  flag: z.string(),
  type: z.literal("reelbug"),
});

/** A player data test of the game. A number test passes when the value is more than `moreThan`. */
const playerDataTest = z.union([
  z.strictObject({
    field: z.string(),
    value: z.boolean(),
  }),
  z.strictObject({
    field: z.string(),
    moreThan: z.int(),
  }),
]);

/**
 * The game also counts an entry as collected, without saving it, when its conditions are met. These
 * mirror `MateriumItem.IsCollected` of the game.
 */
const materiumItem = z.strictObject({
  ...itemBase,
  collectedByDefault: z.literal(true).optional(),
  flag: z.string(),

  /** Passes when every test of any group passes. */
  playerDataTests: z
    .array(z.array(playerDataTest).min(1).readonly())
    .min(1)
    .optional(),

  /** Collected once any of these quests is completed. */
  quests: z.array(z.string()).min(1).optional(),

  /** Collected once any of these tools is unlocked. */
  tools: z.array(z.string()).min(1).optional(),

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

export const itemSchema = z
  .discriminatedUnion("type", [
    flagCheck.extend({
      ...itemBase,

      /** What the item does when it is used from the inventory. */
      use: z.string().optional(),
    }),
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
    flagValueItem,
    highScoreItem,
    questItem,
    journalItem,
    relicItem,
    reelbugItem,
    materiumItem,
    deviceItem,
  ])
  .readonly();

export type Item = z.infer<typeof itemSchema>;
