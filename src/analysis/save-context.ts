import type { ReadonlyRecord } from "complete-common";
import { includes } from "complete-common";
import type { ObjectWithSavedData, SilksongSave } from "../save-parser.ts";
import { STEEL_SOUL_PERMADEATH_MODES } from "../save-parser.ts";
import type { Mode } from "../types/Mode.ts";

interface SceneList<T> {
  readonly serializedList: ReadonlyArray<{
    readonly SceneName: string;
    readonly ID: string;
    readonly Value: T;
  }>;
}

/** The values of a scene list, by scene and ID. */
type SceneValues<T> = ReadonlyMap<string, ReadonlyMap<string, T>>;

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

export function getSaveMode({ saveData }: SaveContext): Mode {
  return includes(
    STEEL_SOUL_PERMADEATH_MODES,
    saveData.playerData.permadeathMode,
  )
    ? "steel"
    : "normal";
}

/** Indexes entries by name. When a name is listed more than once, the first entry wins. */
function indexByName<Entry extends { readonly Name: string }, Value>(
  entries: readonly Entry[],
  getValue: (entry: Entry) => Value,
): ReadonlyMap<string, Value> {
  const index = new Map<string, Value>();
  for (const entry of entries) {
    if (!index.has(entry.Name)) {
      index.set(entry.Name, getValue(entry));
    }
  }

  return index;
}

/** Like the game, the last entry wins when one is listed twice. */
function indexSceneList<T>(list: SceneList<T>): SceneValues<T> {
  const values = new Map<string, Map<string, T>>();
  for (const { SceneName, ID, Value } of list.serializedList) {
    let sceneValues = values.get(SceneName);
    if (sceneValues === undefined) {
      sceneValues = new Map();
      values.set(SceneName, sceneValues);
    }
    sceneValues.set(ID, Value);
  }

  return values;
}

/** Lists that are missing from older saves are treated as empty. */
function indexSavedData(
  ...lists: ReadonlyArray<ObjectWithSavedData | undefined>
): SavedData {
  return indexByName(
    lists.flatMap((list) => list?.savedData ?? []),
    (entry) => entry.Data,
  );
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
    reelbugsDeposited: indexSavedData(playerData.ReelbugsDeposited),
    journalKills: indexByName(
      playerData.EnemyJournalKillData.list,
      (entry) => entry.Record.Kills,
    ),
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

/**
 * The flag that also unlocks each silk skill (`alternateUnlockedTest` in the game). The skill
 * itself is not always marked as unlocked in the save.
 */
const SILK_SKILL_FLAGS: ReadonlyMap<string, string> = new Map([
  ["Parry", "hasParry"],
  ["Silk Bomb", "hasSilkBomb"],
  ["Silk Boss Needle", "hasSilkBossNeedle"],
  ["Silk Charge", "hasSilkCharge"],
  ["Silk Spear", "hasNeedleThrow"],
  ["Thread Sphere", "hasThreadSphere"],
]);

export function isToolUnlocked(
  save: SaveContext | undefined,
  tool: string,
): boolean {
  const flag = SILK_SKILL_FLAGS.get(tool);
  return (
    save?.tools.get(tool)?.["IsUnlocked"] === true
    || (flag !== undefined && getPlayerValue(save, flag) === true)
  );
}

export function isQuestCompleted(
  save: SaveContext | undefined,
  quest: string,
): boolean {
  return save?.quests.get(quest)?.["IsCompleted"] === true;
}

export function isQuestAccepted(
  save: SaveContext | undefined,
  quest: string,
): boolean {
  return save?.quests.get(quest)?.["IsAccepted"] === true;
}

/** Undefined if the collectable has never been picked up. */
export function getCollectableAmount(
  save: SaveContext | undefined,
  collectable: string,
): number | undefined {
  const data = save?.collectables.get(collectable);
  return data === undefined ? undefined : toNumber(data["Amount"]);
}

export function isCarried(
  save: SaveContext | undefined,
  collectable: string,
): boolean {
  return (getCollectableAmount(save, collectable) ?? 0) > 0;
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
