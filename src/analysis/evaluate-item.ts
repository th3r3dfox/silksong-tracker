import type { ReadonlyRecord } from "complete-common";
import { isArray, isObject } from "complete-common";
import type { ObjectWithSavedData, SilksongSave } from "../save-parser.ts";
import { normalizeString, normalizeStringWithUnderscores } from "../strings.ts";
import type { Item } from "../types/Item.ts";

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

/** A save file, with its scene flags flattened by `getSaveFileFlags`. */
export interface SaveContext {
  readonly saveData: SilksongSave;
  readonly flags: ReadonlyRecord<string, unknown>;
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

function getSceneFlag(
  save: SaveContext | undefined,
  scene: string,
  flag: string,
): unknown {
  const sceneFlags = save?.flags[normalizeStringWithUnderscores(scene)];
  return isObject(sceneFlags)
    ? sceneFlags[normalizeStringWithUnderscores(flag)]
    : undefined;
}

function getSceneInt(
  save: SaveContext | undefined,
  scene: string,
  flag: string,
): number | undefined {
  const sceneData: unknown = save?.saveData.sceneData;
  if (!isObject(sceneData)) {
    return undefined;
  }

  const { persistentInts } = sceneData;
  if (!isObject(persistentInts)) {
    return undefined;
  }

  const { serializedList } = persistentInts;
  if (!isArray(serializedList)) {
    return undefined;
  }

  const element = serializedList.find(
    (e: unknown): e is { SceneName: string; Value: number; ID: string } =>
      isObject(e)
      && e["SceneName"] === scene
      && typeof e["Value"] === "number"
      && e["ID"] === flag,
  );

  return element?.Value;
}

function findSavedData(
  lists: ReadonlyArray<ObjectWithSavedData | undefined>,
  name: string,
  normalize: boolean,
): ReadonlyRecord<string, unknown> | undefined {
  const target = normalize ? normalizeString(name) : name;
  for (const list of lists) {
    const entry = list?.savedData.find(
      (element) =>
        (normalize ? normalizeString(element.Name) : element.Name) === target,
    );
    if (entry !== undefined) {
      return entry.Data;
    }
  }

  return undefined;
}

function hasVisited(save: SaveContext | undefined, scene: string): boolean {
  return save?.saveData.playerData.scenesVisited.includes(scene) ?? false;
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
    found: getSceneFlag(save, item.scene, id) === true,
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
      return getSceneFlag(save, check.scene, check.flag) === true;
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
  const playerData = save?.saveData.playerData;

  switch (item.type) {
    case "flag":
    case "boss": {
      return doneIf(getPlayerValue(save, item.flag) === true);
    }

    case "flagInt": {
      return doneIf(toNumber(getPlayerValue(save, item.flag)) >= 1);
    }

    case "key": {
      const flags = item.flags ?? (item.flag === undefined ? [] : [item.flag]);
      return doneIf(flags.some((flag) => getPlayerValue(save, flag) === true));
    }

    case "level": {
      const level = toNumber(getPlayerValue(save, item.flag));
      return {
        ...doneIf(level >= item.required),
        value: level,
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
      const data = findSavedData([playerData?.Collectables], item.flag, false);
      const amount = data === undefined ? undefined : toNumber(data["Amount"]);
      return {
        ...doneIf(amount !== undefined && amount > 0),
        value: amount,
      };
    }

    case "tool": {
      const data = findSavedData(
        [playerData?.Tools, playerData?.ToolEquips],
        item.flag,
        true,
      );
      return doneIf(data?.["IsUnlocked"] === true);
    }

    case "quest": {
      const data = findSavedData(
        [playerData?.QuestCompletionData],
        item.flag,
        true,
      );
      if (data?.["IsCompleted"] === true) {
        return DONE;
      }
      return data?.["IsAccepted"] === true ? IN_PROGRESS : MISSING;
    }

    case "journal": {
      const entry = playerData?.EnemyJournalKillData.list.find(
        (element) => element.Name === item.flag,
      );
      const kills = toNumber(entry?.Record.Kills);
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
      const data = findSavedData(
        [playerData?.Relics, playerData?.MementosDeposited],
        item.flag,
        false,
      );
      if (data?.["IsDeposited"] === true) {
        return DONE;
      }
      return data?.["HasSeenInRelicBoard"] === true
        || data?.["IsCollected"] === true
        ? COLLECTED
        : MISSING;
    }

    case "materium": {
      const data = findSavedData(
        [playerData?.MateriumCollected],
        item.flag,
        false,
      );
      if (data?.["HasSeenInRelicBoard"] === true) {
        return DONE;
      }
      return data?.["IsCollected"] === true ? COLLECTED : MISSING;
    }

    case "device": {
      if (getPlayerValue(save, item.relatedFlag) === true) {
        return DONE;
      }
      return getSceneFlag(save, item.scene, item.flag) === true
        ? COLLECTED
        : MISSING;
    }

    case "sceneBool": {
      return doneIf(getSceneFlag(save, item.scene, item.flag) === true);
    }

    case "geoRock": {
      // The number of hits left, so false means broken.
      return doneIf(getSceneFlag(save, item.scene, item.flag) === false);
    }

    case "sceneInt": {
      const value = getSceneInt(save, item.scene, item.flag);
      return doneIf(
        value !== undefined
          && (item.required === undefined || value >= item.required)
          && (item.maximum === undefined || value <= item.maximum),
      );
    }

    case "sceneVisited": {
      if (!hasVisited(save, item.scene)) {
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
