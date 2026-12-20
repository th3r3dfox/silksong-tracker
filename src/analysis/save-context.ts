import type { ReadonlyRecord } from "complete-common";
import type { ObjectWithSavedData, SilksongSave } from "../save-parser.ts";
import type { SceneValues } from "./scene-values.ts";
import { indexSceneList } from "./scene-values.ts";

/** The data of each entry of one or more `savedData` lists, by name. */
type SavedData = ReadonlyMap<string, ReadonlyRecord<string, unknown>>;

/** A save file, with its lists indexed for lookups. */
export interface SaveContext {
  readonly saveData: SilksongSave;
  readonly collectables: SavedData;
  /** The tools and the crests. */
  readonly tools: SavedData;
  readonly crests: SavedData;
  readonly quests: SavedData;
  readonly relics: SavedData;
  readonly materium: SavedData;
  readonly reelbugsDeposited: SavedData;
  /** The kill count of each journal entry. */
  readonly journalKills: ReadonlyMap<string, number>;
  readonly sceneBools: SceneValues<boolean>;
  readonly sceneInts: SceneValues<number>;
  /** The number of hits left of each rosary rock. */
  readonly geoRocks: SceneValues<number>;
  readonly scenesVisited: ReadonlySet<string>;
}

/** When a name is listed more than once, the first entry wins. */
function indexSavedData(...lists: readonly ObjectWithSavedData[]): SavedData {
  const index = new Map<string, ReadonlyRecord<string, unknown>>();
  for (const list of lists) {
    for (const { Data, Name } of list.savedData) {
      if (!index.has(Name)) {
        index.set(Name, Data);
      }
    }
  }

  return index;
}

function indexJournalKills(
  playerData: SilksongSave["playerData"],
): ReadonlyMap<string, number> {
  const kills = new Map<string, number>();
  for (const { Name, Record } of playerData.EnemyJournalKillData.list) {
    if (!kills.has(Name)) {
      kills.set(Name, Record.Kills);
    }
  }

  return kills;
}

export function createSaveContext(saveData: SilksongSave): SaveContext {
  const { playerData, sceneData } = saveData;
  return {
    saveData,
    collectables: indexSavedData(playerData.Collectables),
    tools: indexSavedData(playerData.Tools, playerData.ToolEquips),
    crests: indexSavedData(playerData.ToolEquips),
    quests: indexSavedData(playerData.QuestCompletionData),
    relics: indexSavedData(playerData.Relics, playerData.MementosDeposited),
    materium: indexSavedData(playerData.MateriumCollected),
    reelbugsDeposited: indexSavedData(
      playerData.ReelbugsDeposited ?? { savedData: [] },
    ),
    journalKills: indexJournalKills(playerData),
    sceneBools: indexSceneList(sceneData.persistentBools),
    sceneInts: indexSceneList(sceneData.persistentInts),
    geoRocks: indexSceneList(sceneData.geoRocks),
    scenesVisited: new Set(playerData.scenesVisited),
  };
}

export function toNumber(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

export function getPlayerValue(
  save: SaveContext | undefined,
  flag: string,
): unknown {
  const playerData: ReadonlyRecord<string, unknown> | undefined =
    save?.saveData.playerData;
  return playerData?.[flag];
}

export function isToolUnlocked(
  save: SaveContext | undefined,
  tool: string,
): boolean {
  return save?.tools.get(tool)?.["IsUnlocked"] === true;
}

/** Undefined if the collectable has never been picked up. */
export function getCollectableAmount(
  save: SaveContext | undefined,
  collectable: string,
): number | undefined {
  const data = save?.collectables.get(collectable);
  return data === undefined ? undefined : toNumber(data["Amount"]);
}

export function getSceneValue<T>(
  values: SceneValues<T> | undefined,
  scene: string,
  id: string,
): T | undefined {
  return values?.get(scene)?.get(id);
}

export function isSceneBoolSet(
  save: SaveContext | undefined,
  scene: string,
  id: string,
): boolean {
  return getSceneValue(save?.sceneBools, scene, id) === true;
}

export function hasVisited(
  save: SaveContext | undefined,
  scene: string,
): boolean {
  return save?.scenesVisited.has(scene) ?? false;
}
