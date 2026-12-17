import { isArray, isObject } from "complete-common";
import type { ObjectWithSavedData, SilksongSave } from "../save-parser.ts";
import { normalizeString, normalizeStringWithUnderscores } from "../strings.ts";
import type { Item } from "../types/Item.ts";

/** Returns the secret areas of a room and whether each one has been revealed. */
export function getSecretAreas(
  item: Item,
  saveDataFlags: Record<string, unknown> | undefined,
): ReadonlyArray<{ id: string; found: boolean }> {
  if (item.type !== "sceneVisited" || item.secrets === undefined) {
    return [];
  }

  const sceneFlags =
    saveDataFlags === undefined
      ? undefined
      : saveDataFlags[normalizeStringWithUnderscores(item.scene)];

  return item.secrets.map((id) => ({
    id,
    found:
      isObject(sceneFlags)
      && sceneFlags[normalizeStringWithUnderscores(id)] === true,
  }));
}

export function getSaveDataValue(
  saveData: SilksongSave | undefined,
  saveDataFlags: Record<string, unknown> | undefined,
  item: Item,
): unknown {
  if (saveData === undefined || saveDataFlags === undefined) {
    return undefined;
  }

  const { playerData, sceneData } = saveData;
  const playerDataExpanded: Record<string, unknown> = playerData;
  const sceneDataExpanded: Record<string, unknown> = sceneData;

  const { type } = item;

  switch (type) {
    case "flag": {
      const { flag } = item;
      return playerDataExpanded[flag];
    }

    case "collectable": {
      const { flag } = item;
      const { savedData } = playerData.Collectables;

      const entry = savedData.find((element) => element.Name === flag);
      if (entry === undefined) {
        return undefined;
      }

      const { Data } = entry;
      const { Amount } = Data;
      return Amount ?? 0;
    }

    case "tool": {
      const { flag } = item;
      const normalizedFlag = normalizeString(flag);

      function findIn(object: ObjectWithSavedData) {
        const matchingElement = object.savedData.find(
          (element) => normalizeString(element.Name) === normalizedFlag,
        );

        if (matchingElement === undefined) {
          return undefined;
        }

        return matchingElement;
      }

      const { Tools, ToolEquips } = playerData;
      const entry = findIn(Tools) ?? findIn(ToolEquips);
      if (entry === undefined) {
        return undefined;
      }

      return entry.Data["IsUnlocked"] === true;
    }

    // Wishes
    case "quest": {
      const { flag } = item;
      const normalizedFlag = normalizeString(flag);

      const { QuestCompletionData } = playerData;
      const entry = QuestCompletionData.savedData.find(
        (e) => normalizeString(e.Name) === normalizedFlag,
      );
      if (entry === undefined) {
        return undefined;
      }

      const { Data } = entry;

      if (Data["IsCompleted"] === true) {
        return "completed";
      }

      if (Data["IsAccepted"] === true) {
        return "accepted";
      }

      return false;
    }

    // Mask Shards, Heart Pieces etc.
    case "sceneBool": {
      const { scene, flag, required } = item;

      const normalizedScene = normalizeStringWithUnderscores(scene);
      const normalizedFlag = normalizeStringWithUnderscores(flag);

      const sceneFlags = saveDataFlags[normalizedScene];
      if (isObject(sceneFlags)) {
        const value = sceneFlags[normalizedFlag];

        if (
          flag === "Shell Fossil Mimic"
          || flag === "Shell Fossil Mimic AppearVariant"
        ) {
          const sceneValue = checkSceneValue(sceneDataExpanded, scene, flag);
          return required === sceneValue;
        }

        if (value !== undefined) {
          return value;
        }
      }

      return false;
    }

    case "sceneInt": {
      const value = checkSceneValue(sceneDataExpanded, item.scene, item.flag);
      return (
        value !== undefined
        && (item.required === undefined || value >= item.required)
        && (item.maximum === undefined || value <= item.maximum)
      );
    }

    case "geoRock": {
      const sceneFlags =
        saveDataFlags[normalizeStringWithUnderscores(item.scene)];
      if (!isObject(sceneFlags)) {
        return false;
      }

      return sceneFlags[normalizeStringWithUnderscores(item.flag)] === false;
    }

    case "key": {
      if ("flags" in item && item.flags) {
        return item.flags.some((flag) => playerDataExpanded[flag] === true);
      }
      const { flag } = item;
      if (typeof flag !== "string" || flag === "") {
        return false;
      }
      return playerDataExpanded[flag] === true;
    }

    case "quill": {
      const { flag } = item;

      // If player does not have quill, return 0.
      if (playerDataExpanded["hasQuill"] !== true) {
        return 0;
      }

      // Always return the number, unlock is calculated later.
      return playerDataExpanded[flag] ?? 0;
    }

    // Silk Hearts, Memories etc.
    case "sceneVisited": {
      const scenes = playerData.scenesVisited;
      return scenes.includes(item.scene);
    }

    // Numeric progressions (Needle, ToolPouchUpgrades, ToolKitUpgrades, etc.)
    case "level": {
      const { flag } = item;

      // Always return the number, unlock is calculated later.
      return playerDataExpanded[flag] ?? 0;
    }

    case "flagInt": {
      const { flag } = item;

      const current = playerDataExpanded[flag];
      return typeof current === "number" ? current >= 1 : false;
    }

    case "journal": {
      const { list } = playerData.EnemyJournalKillData;
      const entry = list.find((element) => element.Name === item.flag);
      if (entry === undefined) {
        return 0; // invece di false
      }

      const { Record } = entry;
      const { Kills } = Record;
      return Kills;
    }

    case "relic": {
      const { Relics, MementosDeposited } = playerData;

      const combinedList = [
        ...Relics.savedData,
        ...MementosDeposited.savedData,
      ];

      const entry = combinedList.find((element) => element.Name === item.flag);
      if (entry === undefined) {
        return false;
      }

      const { Data } = entry;

      if (Data["IsDeposited"] === true) {
        return "deposited";
      }

      if (Data["HasSeenInRelicBoard"] === true) {
        return "collected";
      }

      if (Data["IsCollected"] === true) {
        return "collected";
      }

      return false;
    }

    case "materium": {
      const { MateriumCollected } = playerData;

      const entry = MateriumCollected.savedData.find(
        (element) => element.Name === item.flag,
      );
      if (entry === undefined) {
        return false;
      }

      const { Data } = entry;

      if (Data["HasSeenInRelicBoard"] === true) {
        return "deposited";
      }

      if (Data["IsCollected"] === true) {
        return "collected";
      }

      return false;
    }

    // Materium, Farsight, etc.
    case "device": {
      const { scene, flag, relatedFlag } = item;

      const normalizedScene = normalizeStringWithUnderscores(scene);
      const normalizedFlag = normalizeStringWithUnderscores(flag);

      if (playerDataExpanded[relatedFlag] === true) {
        return "deposited";
      }

      const sceneFlags = saveDataFlags[normalizedScene];
      if (isObject(sceneFlags) && sceneFlags[normalizedFlag] === true) {
        return "collected";
      }

      return false;
    }

    case "boss": {
      const { flag } = item;

      // Boss items are simple boolean flags.
      return playerDataExpanded[flag];
    }

    case "anyOf": {
      const results: unknown[] = [];

      for (const check of item.anyOf) {
        const mockItem = {
          ...item,
          type: check.type,
          flag: "flag" in check ? check.flag : undefined,
          scene: "scene" in check ? check.scene : undefined,
          required: "required" in check ? check.required : undefined,
        } as Item;

        const checkResult = getSaveDataValue(saveData, saveDataFlags, mockItem);
        results.push(checkResult);
      }

      return results;
    }
  }
}

function checkSceneValue(
  sceneDataExpanded: unknown,
  scene: string,
  flag: string,
): number | undefined {
  const { persistentInts } = sceneDataExpanded as { persistentInts: unknown };

  if (!isObject(persistentInts)) {
    return undefined;
  }
  const { serializedList } = persistentInts as { serializedList: unknown };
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

  return element ? element.Value : undefined;
}
