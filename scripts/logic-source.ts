// The parts of "map_logic.json" of the Silksong Archipelago Randomizer that the logic is compiled
// from.

import { z } from "zod";
import { stringsSchema } from "../src/analysis/logic-schema.ts";

const itemCountSchema = z.object({
  items: stringsSchema,
  minimum: z.int(),
});

export type ItemCount = z.infer<typeof itemCountSchema>;

const sourceAlternativeSchema = z.object({
  all_of: stringsSchema.optional(),
  any_of: stringsSchema.optional(),
  item_counts: z.array(itemCountSchema).readonly().optional(),
  minimum_any_of: z.int().optional(),
  minimum_skip_tier: z.int().optional(),
  require_any_crest: z.boolean().optional(),
  require_silk_spear: z.boolean().optional(),
  required_locations: stringsSchema.optional(),
});

export type SourceAlternative = z.infer<typeof sourceAlternativeSchema>;

const sourceGroupSchema = z.object({
  alternatives: z.array(sourceAlternativeSchema).readonly(),
});
const sourceGroupsSchema = z.record(z.string(), sourceGroupSchema);

export type SourceGroups = z.infer<typeof sourceGroupsSchema>;

const roomNodeSchema = z.object({ id: z.string() });
const roomSchema = z.object({
  in_game_id: z.string(),
  nodes: z.array(roomNodeSchema).readonly(),
});

export const sourceSchema = z.object({
  logic: z.object({
    abstract_requirements: sourceGroupsSchema,
    requirements: sourceGroupsSchema,
  }),
  room_geometry: z.object({ rooms: z.array(roomSchema).readonly() }),
});

export type LogicSource = z.infer<typeof sourceSchema>;
