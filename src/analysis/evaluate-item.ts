import type { ReadonlyRecord } from "complete-common";
import type { ObjectWithSavedData, SilksongSave } from "../save-parser.ts";
import type { Item } from "../types/Item.ts";
import type { SceneValues } from "./scene-values.ts";
import { indexSceneList } from "./scene-values.ts";

type ItemStatus = "missing" | "inProgress" | "done";

interface ItemStatusResult {
  readonly status: ItemStatus;
  /** Whether the item counts toward its category total. */
  readonly countsAsObtained: boolean;
}

export interface ItemResult extends ItemStatusResult {
  /** A number to display with the item, such as a kill count or an upgrade level. */
  readonly value: number | undefined;
  readonly secrets: ReadonlyArray<{
    readonly id: string;
    readonly found: boolean;
  }>;
}

/** The data of each entry of one or more `savedData` lists, by name. */
type SavedData = ReadonlyMap<string, ReadonlyRecord<string, unknown>>;

/** A save file, with its lists indexed for lookups. */
export interface SaveContext {
  readonly saveData: SilksongSave;
  readonly collectables: SavedData;
  readonly tools: SavedData;
  readonly quests: SavedData;
  readonly relics: SavedData;
  readonly materium: SavedData;
  /** The kill count of each journal entry. */
  readonly journalKills: ReadonlyMap<string, number>;
  readonly sceneBools: SceneValues<boolean>;
  readonly sceneInts: SceneValues<number>;
  /** The number of hits left of each rosary rock. */
  readonly geoRocks: SceneValues<number>;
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
    quests: indexSavedData(playerData.QuestCompletionData),
    relics: indexSavedData(playerData.Relics, playerData.MementosDeposited),
    materium: indexSavedData(playerData.MateriumCollected),
    journalKills: indexJournalKills(playerData),
    sceneBools: indexSceneList(sceneData.persistentBools),
    sceneInts: indexSceneList(sceneData.persistentInts),
    geoRocks: indexSceneList(sceneData.geoRocks),
  };
}

type ItemCheck = Extract<Item, { type: "anyOf" }>["anyOf"][number];

const MISSING = {
  countsAsObtained: false,
  status: "missing",
} as const;
const IN_PROGRESS = {
  countsAsObtained: false,
  status: "inProgress",
} as const;
const DONE = {
  countsAsObtained: true,
  status: "done",
} as const;

/** Collected but not yet deposited still counts toward the category total. */
const COLLECTED = {
  countsAsObtained: true,
  status: "inProgress",
} as const;

function doneIf(condition: boolean): ItemStatusResult {
  return condition ? DONE : MISSING;
}

function toNumber(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function getPlayerValue(save: SaveContext | undefined, flag: string): unknown {
  const playerData: ReadonlyRecord<string, unknown> | undefined =
    save?.saveData.playerData;
  return playerData?.[flag];
}

function getSceneValue<T>(
  values: SceneValues<T> | undefined,
  scene: string,
  id: string,
): T | undefined {
  return values?.get(scene)?.get(id);
}

function isSceneBoolSet(
  save: SaveContext | undefined,
  scene: string,
  id: string,
): boolean {
  return getSceneValue(save?.sceneBools, scene, id) === true;
}

function hasVisited(save: SaveContext | undefined, scene: string): boolean {
  return save?.saveData.playerData.scenesVisited.includes(scene) ?? false;
}

type MateriumItem = Extract<Item, { type: "materium" }>;
type PlayerDataTest = NonNullable<
  MateriumItem["playerDataTests"]
>[number][number];

function isPlayerDataTestFulfilled(
  test: PlayerDataTest,
  save: SaveContext,
): boolean {
  const value = getPlayerValue(save, test.field);
  if ("value" in test) {
    const isTrue = value === true;
    return isTrue === test.value;
  }
  return toNumber(value) > test.moreThan;
}

/** Mirrors `MateriumItem.IsCollected` of the game, which does not save most entries. */
function isMateriumCollected(
  item: MateriumItem,
  save: SaveContext | undefined,
): boolean {
  if (save === undefined) {
    return false;
  }

  if (save.materium.get(item.flag)?.["IsCollected"] === true) {
    return true;
  }

  const { playerDataTests } = item;
  if (
    playerDataTests !== undefined
    && playerDataTests.every((group) =>
      group.some((test) => !isPlayerDataTestFulfilled(test, save)),
    )
  ) {
    return false;
  }

  if (item.quests !== undefined) {
    return item.quests.some(
      (quest) => save.quests.get(quest)?.["IsCompleted"] === true,
    );
  }

  if (item.tools !== undefined) {
    return item.tools.some(
      (tool) => save.tools.get(tool)?.["IsUnlocked"] === true,
    );
  }

  return item.collectedByDefault === true || playerDataTests !== undefined;
}

/** Returns the secret areas of a room and whether each one has been revealed. */
function getSecretAreas(
  item: Item,
  save: SaveContext | undefined,
): ItemResult["secrets"] {
  if (item.type !== "sceneVisited" || item.secrets === undefined) {
    return [];
  }

  return item.secrets.map((id) => ({
    found: isSceneBoolSet(save, item.scene, id),
    id,
  }));
}

function isCheckDone(check: ItemCheck, save: SaveContext | undefined): boolean {
  switch (check.type) {
    case "flag": {
      return getPlayerValue(save, check.flag) === true;
    }

    case "flagInt": {
      return toNumber(getPlayerValue(save, check.flag)) >= 1;
    }

    case "sceneBool": {
      return isSceneBoolSet(save, check.scene, check.flag);
    }

    case "sceneVisited": {
      return hasVisited(save, check.scene);
    }

    case "level": {
      return toNumber(getPlayerValue(save, check.flag)) >= check.required;
    }
  }
}

/** Returns the status of an item and the number to display with it. */
function evaluateStatus(
  item: Item,
  save: SaveContext | undefined,
): ItemStatusResult & { readonly value?: number } {
  switch (item.type) {
    case "flag":
    case "flagInt":
    case "sceneBool": {
      return doneIf(isCheckDone(item, save));
    }

    case "level": {
      return {
        ...doneIf(isCheckDone(item, save)),
        value: toNumber(getPlayerValue(save, item.flag)),
      };
    }

    case "quill": {
      const state =
        getPlayerValue(save, "hasQuill") === true
          ? toNumber(getPlayerValue(save, item.flag))
          : 0;
      return {
        ...doneIf(state === item.required),
        value: state,
      };
    }

    case "collectable": {
      const data = save?.collectables.get(item.flag);
      const amount = data === undefined ? undefined : toNumber(data["Amount"]);
      return {
        ...doneIf(amount !== undefined && amount > 0),
        value: amount,
      };
    }

    case "tool": {
      const data = save?.tools.get(item.flag);
      return doneIf(data?.["IsUnlocked"] === true);
    }

    case "quest": {
      const data = save?.quests.get(item.flag);
      if (data?.["IsCompleted"] === true) {
        return DONE;
      }
      return data?.["IsAccepted"] === true ? IN_PROGRESS : MISSING;
    }

    case "journal": {
      const kills = save?.journalKills.get(item.flag) ?? 0;
      if (kills >= item.required) {
        return {
          ...DONE,
          value: kills,
        };
      }
      return {
        ...(kills > 0 ? IN_PROGRESS : MISSING),
        value: kills,
      };
    }

    case "relic": {
      const data = save?.relics.get(item.flag);
      if (data?.["IsDeposited"] === true) {
        return DONE;
      }
      return data?.["HasSeenInRelicBoard"] === true
        || data?.["IsCollected"] === true
        ? COLLECTED
        : MISSING;
    }

    case "materium": {
      return doneIf(isMateriumCollected(item, save));
    }

    case "device": {
      if (getPlayerValue(save, item.relatedFlag) === true) {
        return DONE;
      }
      return isSceneBoolSet(save, item.scene, item.flag) ? COLLECTED : MISSING;
    }

    case "geoRock": {
      const hitsLeft = getSceneValue(save?.geoRocks, item.scene, item.flag);
      return doneIf(hitsLeft === 0);
    }

    case "sceneInt": {
      const value = getSceneValue(save?.sceneInts, item.scene, item.flag);
      return doneIf(
        value !== undefined
          && (item.required === undefined || value >= item.required)
          && (item.maximum === undefined || value <= item.maximum)
          && value !== item.notEqual,
      );
    }

    case "sceneVisited": {
      if (!isCheckDone(item, save)) {
        return MISSING;
      }
      const allSecretsFound = getSecretAreas(item, save).every(
        (secret) => secret.found,
      );
      return allSecretsFound ? DONE : IN_PROGRESS;
    }

    case "anyOf": {
      return doneIf(item.anyOf.some((check) => isCheckDone(check, save)));
    }
  }
}

/** Evaluates an item against a save, or without one when `save` is undefined. */
export function evaluateItem(
  item: Item,
  save: SaveContext | undefined,
): ItemResult {
  const { status, countsAsObtained, value } = evaluateStatus(item, save);
  return {
    value,
    secrets: getSecretAreas(item, save),
    status,
    countsAsObtained,
  };
}
