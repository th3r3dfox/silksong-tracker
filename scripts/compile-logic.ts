/**
 * Compiles the item-randomizer logic of the Silksong Archipelago Randomizer
 * (https://github.com/Batatvideogames/silksong-archipelago-randomizer, MIT license) into the
 * compact form read by "src/analysis/reachability.ts".
 *
 * Usage: npm run compile-logic -- <path to APWorld/silksong/map_logic.json>
 *
 * Tricks and glitches (every "Technique" and the "Proficient" options) are forced off, so an item
 * only counts as reachable if it can be reached with plain movement.
 */

import { readFile, writeFile } from "complete-node";
import path from "node:path";
import { z } from "zod";
import { DATA_FILES } from "../src/analysis/items.ts";

const REPO_ROOT = path.resolve(import.meta.dirname, "..");
const LOGIC_DIR = path.join(REPO_ROOT, "src", "data", "logic");
const LOCATIONS_PATH = path.join(LOGIC_DIR, "locations.json");
const OUTPUT_PATH = path.join(LOGIC_DIR, "compiled.json");

/** Options that the save decides, so they must not be folded into constants. */
const SAVE_OPTIONS: ReadonlySet<string> = new Set([
  "Option: Steel Soul Off",
  "Option: Steel Soul On",
]);

const FORCED_OFF_PREFIXES = [
  "Technique:",
  "Option: Proficient",
  "Option: Elite Ball Knowledge",
  "Option: Flea Brew Jump Logic",
  "Option: Bellshrinesanity On",
  "Option: Entrance Randomizer On",
] as const;

const CREST_LEAVES = [
  "Crest: Hunter",
  "Crest: Reaper",
  "Crest: Shaman",
  "Crest: Architect",
  "Crest: Wanderer",
  "Crest: Beast",
  "Crest: Witch",
] as const;

/** Skills that the randomizer only counts as usable while a crest is equipped. */
const CREST_REQUIRED_LEAVES = [
  "Silk Soar",
  "Clawline",
  "Faydown Cloak",
  "Drifter's Cloak",
  "Needolin",
  "Needle Strike",
] as const;

const stringsSchema = z.array(z.string()).readonly();
const itemCountSchema = z.object({
  items: stringsSchema,
  minimum: z.int(),
});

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

type SourceAlternative = z.infer<typeof sourceAlternativeSchema>;

const sourceGroupSchema = z.object({
  alternatives: z.array(sourceAlternativeSchema).readonly(),
});
const sourceGroupsSchema = z.record(z.string(), sourceGroupSchema);
const roomNodeSchema = z.object({ id: z.string() });
const roomSchema = z.object({
  in_game_id: z.string(),
  nodes: z.array(roomNodeSchema).readonly(),
});

const sourceSchema = z.object({
  logic: z.object({
    abstract_requirements: sourceGroupsSchema,
    requirements: sourceGroupsSchema,
  }),
  room_geometry: z.object({ rooms: z.array(roomSchema).readonly() }),
});

/** A requirement after constant folding, still using names. */
interface Alternative {
  readonly allOf: readonly string[];
  readonly anyOf: readonly string[];
  readonly minimumAnyOf: number;
  readonly requiredLocations: readonly string[];
  readonly itemCounts: ReadonlyArray<Readonly<z.infer<typeof itemCountSchema>>>;
  readonly requireCrest: boolean;
  readonly requireSpear: boolean;
}

/** The compiled form of one alternative. Numbers are indexes into the symbol table. */
interface CompiledAlternative {
  readonly a?: readonly number[];
  readonly c?: ReadonlyArray<readonly [readonly number[], number]>;
  readonly k?: 1;
  readonly m?: number;
  readonly o?: readonly number[];
  readonly r?: readonly string[];
  readonly s?: 1;
}

const ALWAYS_TRUE = {
  allOf: [],
  anyOf: [],
  minimumAnyOf: 1,
  requiredLocations: [],
  itemCounts: [],
  requireCrest: false,
  requireSpear: false,
} as const satisfies Alternative;

function getForcedConstant(name: string, alternativeCount: number) {
  if (SAVE_OPTIONS.has(name)) {
    return undefined;
  }
  if (FORCED_OFF_PREFIXES.some((prefix) => name.startsWith(prefix))) {
    return false;
  }
  return name.startsWith("Option:") ? alternativeCount > 0 : undefined;
}

function isAlwaysTrue(alternative: Alternative): boolean {
  return (
    !alternative.requireCrest
    && !alternative.requireSpear
    && alternative.allOf.length === 0
    && alternative.anyOf.length === 0
    && alternative.requiredLocations.length === 0
    && alternative.itemCounts.length === 0
  );
}

class LogicCompiler {
  private readonly abstractRequirements: z.infer<typeof sourceGroupsSchema>;
  private readonly locationRequirements: z.infer<typeof sourceGroupsSchema>;
  private readonly constants = new Map<string, boolean>();
  private readonly graph = new Map<string, readonly Alternative[]>();

  constructor(source: z.infer<typeof sourceSchema>) {
    this.abstractRequirements = source.logic.abstract_requirements;
    this.locationRequirements = source.logic.requirements;

    for (const [name, group] of Object.entries(this.abstractRequirements)) {
      const constant = getForcedConstant(name, group.alternatives.length);
      if (constant !== undefined) {
        this.constants.set(name, constant);
      }
    }

    let changed = true;
    while (changed) {
      changed = false;
      for (const [name, group] of Object.entries(this.abstractRequirements)) {
        if (this.constants.has(name) || SAVE_OPTIONS.has(name)) {
          continue;
        }
        const result = this.foldGroup(group.alternatives);
        if (typeof result !== "boolean") {
          continue;
        }

        this.constants.set(name, result);
        changed = true;
      }
    }

    for (const [name, group] of Object.entries(this.abstractRequirements)) {
      if (this.constants.has(name) || SAVE_OPTIONS.has(name)) {
        continue;
      }
      const result = this.foldGroup(group.alternatives);
      if (typeof result !== "boolean") {
        this.graph.set(name, result);
      }
    }
  }

  private foldAllOf(names: readonly string[]): readonly string[] | undefined {
    const allOf: string[] = [];
    for (const name of names) {
      const constant = this.constants.get(name);
      if (constant === false) {
        return undefined;
      }
      if (constant === undefined) {
        allOf.push(name);
      }
    }
    return allOf;
  }

  /** Returns undefined if the alternative can never be met. */
  private foldAlternative(
    alternative: SourceAlternative,
  ): Alternative | undefined {
    if ((alternative.minimum_skip_tier ?? 0) > 0) {
      return undefined;
    }
    const allOf = this.foldAllOf(alternative.all_of ?? []);
    if (allOf === undefined) {
      return undefined;
    }

    const anyOfNames = [...new Set(alternative.any_of)];
    let anyOf: readonly string[] = [];
    let minimumAnyOf = 1;
    if (anyOfNames.length > 0) {
      const alwaysTrue = anyOfNames.filter(
        (name) => this.constants.get(name) === true,
      );
      const unknown = anyOfNames.filter((name) => !this.constants.has(name));
      const needed = (alternative.minimum_any_of ?? 1) - alwaysTrue.length;
      if (unknown.length < needed) {
        return undefined;
      }
      if (needed > 0) {
        anyOf = unknown;
        minimumAnyOf = needed;
      }
    }

    return {
      allOf,
      anyOf,
      minimumAnyOf,
      requiredLocations: alternative.required_locations ?? [],
      itemCounts: alternative.item_counts ?? [],
      requireCrest: alternative.require_any_crest ?? false,
      requireSpear: alternative.require_silk_spear ?? false,
    };
  }

  /** Returns true or false for a constant group, otherwise the folded alternatives. */
  private foldGroup(
    alternatives: readonly SourceAlternative[],
  ): readonly Alternative[] | boolean {
    const folded: Alternative[] = [];
    for (const alternative of alternatives) {
      const result = this.foldAlternative(alternative);
      if (result === undefined) {
        continue;
      }
      if (isAlwaysTrue(result)) {
        return true;
      }
      folded.push(result);
    }

    return folded.length === 0 ? false : folded;
  }

  getConstant(name: string): boolean | undefined {
    return this.constants.get(name);
  }

  getNode(name: string): readonly Alternative[] | undefined {
    return this.graph.get(name);
  }

  isNode(name: string): boolean {
    return this.graph.has(name);
  }

  hasLocation(name: string): boolean {
    return this.locationRequirements[name] !== undefined;
  }

  getNodes(): ReadonlyMap<string, readonly Alternative[]> {
    return this.graph;
  }

  getLocation(name: string): readonly Alternative[] {
    const group = this.locationRequirements[name];
    if (group === undefined) {
      return [];
    }
    const result = this.foldGroup(group.alternatives);
    if (typeof result === "boolean") {
      return result ? [ALWAYS_TRUE] : [];
    }
    return result;
  }
}

/**
 * Returns a function that says whether the logic can reach a name (a node, or a location prefixed
 * with "Location: ") when every leaf is had.
 */
function getReachableWithEverything(
  compiler: LogicCompiler,
): (name: string) => boolean {
  const reachable = new Set<string>();

  const has = (name: string) =>
    reachable.has(name)
    || compiler.getConstant(name) === true
    || (!compiler.isNode(name) && compiler.getConstant(name) === undefined);

  const isMet = (
    alternative: Alternative,
    locationStack: readonly string[],
  ): boolean =>
    alternative.allOf.every((name) => has(name))
    && (alternative.anyOf.length === 0
      || alternative.anyOf.filter((name) => has(name)).length
        >= alternative.minimumAnyOf)
    && alternative.requiredLocations.every((name) =>
      isLocationReachable(name, locationStack),
    );

  function isLocationReachable(
    name: string,
    locationStack: readonly string[],
  ): boolean {
    if (locationStack.includes(name)) {
      return false;
    }
    const stack = [...locationStack, name];
    return compiler
      .getLocation(name)
      .some((alternative) => isMet(alternative, stack));
  }

  let grew = true;
  while (grew) {
    grew = false;
    for (const [name, alternatives] of compiler.getNodes()) {
      if (
        reachable.has(name)
        || alternatives.every((alternative) => !isMet(alternative, []))
      ) {
        continue;
      }

      reachable.add(name);
      grew = true;
    }
  }

  const locationPrefix = "Location: ";
  return (name) =>
    name.startsWith(locationPrefix)
      ? isLocationReachable(name.slice(locationPrefix.length), [])
      : has(name);
}

function getTrackerScenes(): ReadonlySet<string> {
  const scenes = new Set<string>();
  for (const categories of Object.values(DATA_FILES)) {
    for (const category of categories) {
      for (const item of category.items) {
        if ("scene" in item && item.scene !== undefined) {
          scenes.add(item.scene);
        }
      }
    }
  }
  return scenes;
}

function getNodesByScene(
  source: z.infer<typeof sourceSchema>,
): ReadonlyMap<string, readonly string[]> {
  const nodesByScene = new Map<string, string[]>();
  for (const room of source.room_geometry.rooms) {
    const key = room.in_game_id.toLowerCase();
    const nodes = nodesByScene.get(key) ?? [];
    for (const node of room.nodes) {
      nodes.push(`Room Node: ${node.id}`);
    }
    nodesByScene.set(key, nodes);
  }
  return nodesByScene;
}

function getIndex(indexes: ReadonlyMap<string, number>, name: string): number {
  const index = indexes.get(name);
  if (index === undefined) {
    throw new Error(`Unknown logic symbol: ${name}`);
  }
  return index;
}

function compileAlternative(
  alternative: Alternative,
  symbolIndexes: ReadonlyMap<string, number>,
  leafIndexes: ReadonlyMap<string, number>,
): CompiledAlternative {
  const getSymbols = (names: readonly string[]) =>
    names.map((name) => getIndex(symbolIndexes, name));
  const counts = alternative.itemCounts.map(
    ({ items, minimum }) =>
      [items.map((name) => getIndex(leafIndexes, name)), minimum] as const,
  );

  return {
    ...(alternative.allOf.length > 0 && { a: getSymbols(alternative.allOf) }),
    ...(counts.length > 0 && { c: counts }),
    ...(alternative.requireCrest && { k: 1 as const }),
    ...(alternative.minimumAnyOf !== 1 && { m: alternative.minimumAnyOf }),
    ...(alternative.anyOf.length > 0 && { o: getSymbols(alternative.anyOf) }),
    ...(alternative.requiredLocations.length > 0 && {
      r: alternative.requiredLocations,
    }),
    ...(alternative.requireSpear && { s: 1 as const }),
  };
}

/** Escapes non-ASCII characters, so that the file passes the lint check for them. */
function escapeNonASCII(json: string): string {
  return json.replaceAll(
    /[^\t\n\r\u{20}-\u{7E}]/gv,
    (character) =>
      String.raw`\u${(character.codePointAt(0) ?? 0).toString(16).padStart(4, "0")}`,
  );
}

/** The locations and rooms that the tracker uses, and the nodes that they depend on. */
interface UsedLogic {
  readonly locations: ReadonlyMap<string, readonly Alternative[]>;
  /** The nodes of each room, by scene. */
  readonly rooms: ReadonlyMap<string, readonly string[]>;
  readonly usedNodes: ReadonlySet<string>;
}

function getTrackerLocations(
  compiler: LogicCompiler,
  locationMap: Readonly<Record<string, readonly string[]>>,
): readonly string[] {
  const locationNames: string[] = [];
  for (const [itemID, names] of Object.entries(locationMap)) {
    for (const name of names) {
      if (!compiler.hasLocation(name)) {
        throw new Error(
          `Tracker item "${itemID}" is mapped to an unknown location: ${name}`,
        );
      }
      locationNames.push(name);
    }
  }
  return locationNames;
}

function getTrackerRooms(
  compiler: LogicCompiler,
  source: z.infer<typeof sourceSchema>,
): ReadonlyMap<string, readonly string[]> {
  const nodesByScene = getNodesByScene(source);
  const rooms = new Map<string, readonly string[]>();
  for (const scene of [...getTrackerScenes()].toSorted()) {
    const nodes = (nodesByScene.get(scene.toLowerCase()) ?? []).filter(
      (node) => compiler.isNode(node) || compiler.getConstant(node) === true,
    );
    if (nodes.length > 0) {
      rooms.set(scene, nodes);
    }
  }
  return rooms;
}

function collectUsedLogic(
  compiler: LogicCompiler,
  source: z.infer<typeof sourceSchema>,
  locationMap: Readonly<Record<string, readonly string[]>>,
): UsedLogic {
  const rooms = getTrackerRooms(compiler, source);
  const pendingLocations = [...getTrackerLocations(compiler, locationMap)];
  const pendingNodes = rooms.values().toArray().flat();

  const locations = new Map<string, readonly Alternative[]>();
  const usedNodes = new Set<string>();

  const visit = (alternatives: readonly Alternative[]) => {
    for (const alternative of alternatives) {
      pendingNodes.push(...alternative.allOf, ...alternative.anyOf);
      pendingLocations.push(...alternative.requiredLocations);
    }
  };

  while (pendingLocations.length > 0 || pendingNodes.length > 0) {
    const locationName = pendingLocations.pop();
    if (locationName !== undefined) {
      if (!locations.has(locationName)) {
        const alternatives = compiler.getLocation(locationName);
        locations.set(locationName, alternatives);
        visit(alternatives);
      }
      continue;
    }

    const node = pendingNodes.pop();
    if (node === undefined || usedNodes.has(node)) {
      continue;
    }

    usedNodes.add(node);
    visit(compiler.getNode(node) ?? []);
  }

  return {
    locations,
    rooms,
    usedNodes,
  };
}

/**
 * Locations and rooms that the logic cannot reach even with every item are gaps in the logic, not
 * in the save, so the tracker says nothing about them.
 */
function removeUnreachableWithEverything(
  compiler: LogicCompiler,
  used: UsedLogic,
): UsedLogic {
  const isReachableWithEverything = getReachableWithEverything(compiler);
  const isRoomReachable = (nodes: readonly string[]) =>
    nodes.some((node) => isReachableWithEverything(node));

  const unreachable = [
    ...used.locations
      .keys()
      .filter((name) => !isReachableWithEverything(`Location: ${name}`)),
    ...used.rooms
      .entries()
      .filter(([, nodes]) => !isRoomReachable(nodes))
      .map(([scene]) => scene),
  ];
  console.log(
    `Left out because the logic cannot reach them with every item: ${unreachable.join(", ")}`,
  );

  return {
    ...used,
    locations: new Map(
      used.locations
        .entries()
        .filter(([name]) => isReachableWithEverything(`Location: ${name}`)),
    ),
    rooms: new Map(
      used.rooms.entries().filter(([, nodes]) => isRoomReachable(nodes)),
    ),
  };
}

/** The names that the save decides, sorted. */
function getLeaves(
  compiler: LogicCompiler,
  { locations, usedNodes }: UsedLogic,
): readonly string[] {
  const leafNames = new Set<string>([...CREST_LEAVES, "Silkspear"]);
  for (const name of usedNodes) {
    if (!compiler.isNode(name) && compiler.getConstant(name) === undefined) {
      leafNames.add(name);
    }
  }
  for (const alternatives of [
    ...compiler.getNodes().values(),
    ...locations.values(),
  ]) {
    for (const { itemCounts } of alternatives) {
      for (const { items } of itemCounts) {
        for (const item of items) {
          leafNames.add(item);
        }
      }
    }
  }
  return [...leafNames].toSorted();
}

function compileLogic(compiler: LogicCompiler, used: UsedLogic) {
  const leaves = getLeaves(compiler, used);
  const nodes = [...used.usedNodes]
    .filter((name) => compiler.isNode(name))
    .toSorted();

  // Leaves come first in the symbol table, because their names are needed at runtime.
  const symbolIndexes = new Map<string, number>();
  for (const [index, name] of [...leaves, ...nodes].entries()) {
    symbolIndexes.set(name, index);
  }
  for (const name of used.usedNodes) {
    if (compiler.getConstant(name) === true) {
      symbolIndexes.set(name, -1);
    }
  }
  const leafIndexes: ReadonlyMap<string, number> = new Map(
    leaves.map((name, index) => [name, index]),
  );

  const compile = (
    alternatives: readonly Alternative[],
  ): readonly CompiledAlternative[] =>
    alternatives.map((alternative) =>
      compileAlternative(alternative, symbolIndexes, leafIndexes),
    );
  const compileRoom = (roomNodes: readonly string[]): readonly number[] => [
    ...new Set(roomNodes.map((node) => getIndex(symbolIndexes, node))),
  ];

  return {
    crestLeaves: CREST_LEAVES.map((name) => getIndex(leafIndexes, name)),
    crestRequiredLeaves: CREST_REQUIRED_LEAVES.filter((name) =>
      leafIndexes.has(name),
    ).map((name) => getIndex(leafIndexes, name)),
    leaves,
    locations: Object.fromEntries(
      [...used.locations]
        .toSorted(([a], [b]) => a.localeCompare(b))
        .map(([name, alternatives]) => [name, compile(alternatives)]),
    ),
    rooms: Object.fromEntries(
      [...used.rooms].map(([scene, roomNodes]) => [
        scene,
        compileRoom(roomNodes),
      ]),
    ),
    rules: nodes.map((name) => compile(compiler.getNode(name) ?? [])),
    silkspearLeaf: getIndex(leafIndexes, "Silkspear"),
    source:
      "Silksong Archipelago Randomizer (MIT license): https://github.com/Batatvideogames/silksong-archipelago-randomizer",
  };
}

async function main() {
  const sourcePath = process.argv[2];
  if (sourcePath === undefined) {
    throw new Error(
      "Usage: npm run compile-logic -- <path to APWorld/silksong/map_logic.json>",
    );
  }

  const [sourceText, locationsText] = await Promise.all([
    readFile(sourcePath),
    readFile(LOCATIONS_PATH),
  ]);
  const source = sourceSchema.parse(JSON.parse(sourceText));
  const compiler = new LogicCompiler(source);
  const locationMap = z
    .record(z.string(), stringsSchema)
    .parse(JSON.parse(locationsText));

  const used = removeUnreachableWithEverything(
    compiler,
    collectUsedLogic(compiler, source, locationMap),
  );
  const output = compileLogic(compiler, used);

  await writeFile(OUTPUT_PATH, `${escapeNonASCII(JSON.stringify(output))}\n`);
  console.log(
    `Wrote ${OUTPUT_PATH}: ${output.leaves.length} leaves, ${output.rules.length} nodes, ${used.locations.size} locations, ${used.rooms.size} rooms.`,
  );
}

await main();
