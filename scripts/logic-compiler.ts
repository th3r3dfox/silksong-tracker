// Compiles the randomizer logic into the compact form read by "src/analysis/reachability.ts".

import type {
  CompiledAlternative,
  CompiledLogic,
  LocationMap,
} from "../src/analysis/logic-schema.ts";
import { indexLogic, LogicSolver } from "../src/analysis/logic-solver.ts";
import type { FoldedAlternative } from "./fold-logic.ts";
import { FoldedLogic } from "./fold-logic.ts";
import type { LogicSource } from "./logic-source.ts";

const CREST_LEAVES = [
  "Crest: Hunter",
  "Crest: Reaper",
  "Crest: Shaman",
  "Crest: Architect",
  "Crest: Wanderer",
  "Crest: Beast",
  "Crest: Witch",
] as const;

const SILKSPEAR_LEAF = "Silkspear";

/** The crest that Silkspear cannot be used with. */
const SILKSPEAR_EXCLUDED_CREST: (typeof CREST_LEAVES)[number] =
  "Crest: Architect";

/** Skills that the randomizer only counts as usable while a crest is equipped. */
const CREST_REQUIRED_LEAVES = [
  "Silk Soar",
  "Clawline",
  "Faydown Cloak",
  "Drifter's Cloak",
  "Needolin",
  "Needle Strike",
] as const;

function getNodesByScene(
  source: LogicSource,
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
  alternative: FoldedAlternative,
  symbolIndexes: ReadonlyMap<string, number>,
  leafIndexes: ReadonlyMap<string, number>,
): CompiledAlternative {
  const getSymbols = (names: readonly string[]) =>
    names.map((name) => getIndex(symbolIndexes, name));
  const itemCounts = alternative.itemCounts.map(
    ({ items, minimum }) =>
      [items.map((name) => getIndex(leafIndexes, name)), minimum] as const,
  );

  return {
    ...(alternative.allOf.length > 0 && {
      allOf: getSymbols(alternative.allOf),
    }),
    ...(alternative.anyOf.length > 0 && {
      anyOf: getSymbols(alternative.anyOf),
    }),
    ...(itemCounts.length > 0 && { itemCounts }),
    ...(alternative.minimumAnyOf !== 1 && {
      minimumAnyOf: alternative.minimumAnyOf,
    }),
    ...(alternative.requireCrest && { requireCrest: true as const }),
    ...(alternative.requiredLocations.length > 0 && {
      requiredLocations: alternative.requiredLocations,
    }),
    ...(alternative.requireSpear && { requireSpear: true as const }),
  };
}

interface CompileResult {
  readonly logic: CompiledLogic;
  /** The locations and rooms that were left out, since every item is not enough to reach them. */
  readonly unreachable: readonly string[];
}

/** The locations and rooms that the tracker uses, and the symbols that they depend on. */
interface UsedLogic {
  readonly locations: ReadonlyMap<string, readonly FoldedAlternative[]>;
  /** The nodes of each room, by scene. */
  readonly rooms: ReadonlyMap<string, readonly string[]>;
  /** The nodes, leaves and constants that are needed. */
  readonly usedSymbols: ReadonlySet<string>;
}

function getTrackerLocations(
  folded: FoldedLogic,
  locationMap: LocationMap,
): readonly string[] {
  const locationNames: string[] = [];
  for (const [itemKey, names] of Object.entries(locationMap)) {
    for (const name of names) {
      if (!folded.hasLocation(name)) {
        throw new Error(
          `Tracker item "${itemKey}" is mapped to an unknown location: ${name}`,
        );
      }
      locationNames.push(name);
    }
  }
  return locationNames;
}

function getTrackerRooms(
  folded: FoldedLogic,
  source: LogicSource,
  scenes: readonly string[],
): ReadonlyMap<string, readonly string[]> {
  const nodesByScene = getNodesByScene(source);
  const rooms = new Map<string, readonly string[]>();
  for (const scene of scenes) {
    const nodes = (nodesByScene.get(scene.toLowerCase()) ?? []).filter(
      (node) => folded.isNode(node) || folded.getConstant(node) === true,
    );
    if (nodes.length > 0) {
      rooms.set(scene, nodes);
    }
  }
  return rooms;
}

function collectUsedLogic(
  folded: FoldedLogic,
  source: LogicSource,
  locationMap: LocationMap,
  scenes: readonly string[],
): UsedLogic {
  const rooms = getTrackerRooms(folded, source, scenes);
  const pendingLocations = [...getTrackerLocations(folded, locationMap)];
  const pendingSymbols = rooms.values().toArray().flat();

  const locations = new Map<string, readonly FoldedAlternative[]>();
  const usedSymbols = new Set<string>();

  const visit = (alternatives: readonly FoldedAlternative[]) => {
    for (const alternative of alternatives) {
      pendingSymbols.push(...alternative.allOf, ...alternative.anyOf);
      pendingLocations.push(...alternative.requiredLocations);
    }
  };

  while (pendingLocations.length > 0 || pendingSymbols.length > 0) {
    const locationName = pendingLocations.pop();
    if (locationName !== undefined) {
      if (!locations.has(locationName)) {
        const alternatives = folded.getLocation(locationName);
        locations.set(locationName, alternatives);
        visit(alternatives);
      }
      continue;
    }

    const symbol = pendingSymbols.pop();
    if (symbol === undefined || usedSymbols.has(symbol)) {
      continue;
    }

    usedSymbols.add(symbol);
    visit(folded.getNode(symbol) ?? []);
  }

  return {
    locations,
    rooms,
    usedSymbols,
  };
}

/** The names that the save decides, sorted. */
function getLeaves(
  folded: FoldedLogic,
  { locations, usedSymbols }: UsedLogic,
): readonly string[] {
  const leafNames = new Set<string>([...CREST_LEAVES, SILKSPEAR_LEAF]);
  for (const name of usedSymbols) {
    if (!folded.isNode(name) && folded.getConstant(name) === undefined) {
      leafNames.add(name);
    }
  }
  const usedNodeAlternatives = [...usedSymbols].map(
    (name) => folded.getNode(name) ?? [],
  );
  for (const alternatives of [...usedNodeAlternatives, ...locations.values()]) {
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

function compileUsedLogic(folded: FoldedLogic, used: UsedLogic): CompiledLogic {
  const leaves = getLeaves(folded, used);
  const nodes = [...used.usedSymbols]
    .filter((name) => folded.isNode(name))
    .toSorted();

  // Leaves come first in the symbol table, because their names are needed at runtime.
  const symbolIndexes = new Map<string, number>();
  for (const [index, name] of [...leaves, ...nodes].entries()) {
    symbolIndexes.set(name, index);
  }
  for (const name of used.usedSymbols) {
    if (folded.getConstant(name) === true) {
      symbolIndexes.set(name, -1);
    }
  }
  const leafIndexes: ReadonlyMap<string, number> = new Map(
    leaves.map((name, index) => [name, index]),
  );

  const compile = (
    alternatives: readonly FoldedAlternative[],
  ): CompiledLogic["rules"][number] =>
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
      // The "json/sort-keys" lint rule requires the order of the default sort.
      used.locations
        .keys()
        .toArray()
        .toSorted()
        .map((name) => [name, compile(used.locations.get(name) ?? [])]),
    ),
    rooms: Object.fromEntries(
      [...used.rooms].map(([scene, roomNodes]) => [
        scene,
        compileRoom(roomNodes),
      ]),
    ),
    rules: nodes.map((name) => compile(folded.getNode(name) ?? [])),
    silkspearCrestLeaves: CREST_LEAVES.filter(
      (name) => name !== SILKSPEAR_EXCLUDED_CREST,
    ).map((name) => getIndex(leafIndexes, name)),
    silkspearLeaf: getIndex(leafIndexes, SILKSPEAR_LEAF),
    source:
      "Silksong Archipelago Randomizer (MIT license): https://github.com/Batatvideogames/silksong-archipelago-randomizer",
  };
}

/**
 * Locations and rooms that the logic cannot reach even with every item are gaps in the logic, not
 * in the save, so the tracker says nothing about them.
 */
function removeUnreachableWithEverything(logic: CompiledLogic): CompileResult {
  const solver = new LogicSolver(
    indexLogic(logic),
    logic.leaves.map(() => Infinity),
  );
  const unreachable: string[] = [];
  const keepReachable = <T>(
    entries: Readonly<Record<string, T>>,
    isReachable: (name: string) => boolean | undefined,
  ): Record<string, T> =>
    Object.fromEntries(
      Object.entries(entries).filter(([name]) => {
        const reachable = isReachable(name) === true;
        if (!reachable) {
          unreachable.push(name);
        }
        return reachable;
      }),
    );

  const reachableLogic = {
    ...logic,
    locations: keepReachable(logic.locations, (name) =>
      solver.isLocationReachable(name),
    ),
    rooms: keepReachable(logic.rooms, (scene) => solver.isRoomReachable(scene)),
  };
  return {
    logic: reachableLogic,
    unreachable,
  };
}

/**
 * @param source The logic of the randomizer.
 * @param locationMap The randomizer locations of each tracker item, by item key.
 * @param scenes The scenes of the tracker items.
 */
export function compileLogic(
  source: LogicSource,
  locationMap: LocationMap,
  scenes: readonly string[],
): CompileResult {
  const folded = new FoldedLogic(source);
  const used = collectUsedLogic(folded, source, locationMap, scenes);
  return removeUnreachableWithEverything(compileUsedLogic(folded, used));
}
