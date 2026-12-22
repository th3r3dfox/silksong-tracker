import type { SilksongSave } from "../save-parser.ts";
import {
  parseSilksongSave,
  REQUIRED_SAVED_DATA_LISTS,
} from "../save-parser.ts";
import type { Item } from "../types/Item.ts";
import type { SaveAnalysis } from "./analyze-save.ts";
import type { ItemResult } from "./evaluate-item.ts";
import { ALL_ITEMS, getItemKey } from "./items.ts";

/**
 * Synthetic save files for tests. Each item in the data files gets a random state (missing, in
 * progress or done), so every item type and its edge cases show up without committing real saves.
 */

type ItemOfType<Type extends Item["type"]> = Extract<Item, { type: Type }>;

/** A flag item that is not in the data files, with any of its fields replaced. */
export function flagItem(id: string, extra: Partial<Item> = {}): Item {
  return {
    act: 1,
    description: "",
    flag: id,
    icon: "icon.png",
    id,
    label: id,
    link: "https://example.com",
    type: "flag",
    ...extra,
  } as Item;
}

/** A room item that is not in the data files. */
export function sceneItem(id: string, scene: string): Item {
  return {
    act: 1,
    description: "",
    icon: "icon.png",
    id,
    label: id,
    link: "https://example.com",
    scene,
    type: "sceneVisited",
  };
}

/**
 * An analysis with only these items and statuses. An item counts as obtained if it is done, unless
 * the third element says otherwise.
 */
export function analysisWith(
  results: ReadonlyArray<
    readonly [
      item: Item,
      status: ItemResult["status"],
      countsAsObtained?: boolean,
    ]
  >,
  mode: SaveAnalysis["mode"] = "normal",
): SaveAnalysis {
  const items: Record<string, ItemResult> = {};
  for (const [item, status, countsAsObtained] of results) {
    items[getItemKey(item)] = {
      value: undefined,
      secrets: [],
      status,
      countsAsObtained: countsAsObtained ?? status === "done",
    };
  }
  return {
    mode,
    stats: undefined,
    items,
  };
}

function isItemOfType<Type extends Item["type"]>(
  item: Item,
  type: Type,
): item is ItemOfType<Type> {
  return item.type === type;
}

/** Returns the first item of the data files with a type that matches. */
export function findItem<Type extends Item["type"]>(
  type: Type,
  predicate: (item: ItemOfType<Type>) => boolean = () => true,
): ItemOfType<Type> {
  for (const item of ALL_ITEMS) {
    if (isItemOfType(item, type) && predicate(item)) {
      return item;
    }
  }

  throw new Error(`No item of type "${type}" matched.`);
}

/** Returns the key of the first item of the data files with this ID. */
export function getItemKeyOfId(id: string): string {
  const item = ALL_ITEMS.find((element) => element.id === id);
  if (item === undefined) {
    throw new Error(`No item has the ID: ${id}`);
  }
  return getItemKey(item);
}

interface SavedDataEntry {
  Name: string;
  Data: Record<string, unknown>;
}

interface SceneEntry {
  SceneName: string;
  ID: string;
  Value: number | boolean;
}

interface SaveBuilder {
  playerData: Record<string, unknown>;
  savedData: (key: string) => SavedDataEntry[];
  journal: Array<{
    Name: string;
    Record: { Kills: number };
  }>;
  scenesVisited: string[];
  persistentBools: SceneEntry[];
  persistentInts: SceneEntry[];
  geoRocks: SceneEntry[];
}

const PARK_MILLER_MULTIPLIER = 48_271;
const PARK_MILLER_MODULUS = 2_147_483_647;

/** Park-Miller, so that a seed always produces the same numbers. */
function createRandom(seed: string): () => number {
  let state = 1;
  for (const character of seed) {
    state =
      ((state + (character.codePointAt(0) ?? 0)) * PARK_MILLER_MULTIPLIER)
      % PARK_MILLER_MODULUS;
  }

  return () => {
    state = (state * PARK_MILLER_MULTIPLIER) % PARK_MILLER_MODULUS;
    return state / PARK_MILLER_MODULUS;
  };
}

function pick<T>(random: () => number, options: readonly T[]): T {
  const index = Math.floor(random() * options.length);
  if (index >= options.length) {
    throw new Error("Cannot pick from an empty list.");
  }
  return options[index] as T;
}

function setItemState(save: SaveBuilder, item: Item, random: () => number) {
  const { playerData } = save;

  switch (item.type) {
    case "flag": {
      const value = pick(random, [true, false, undefined]);
      if (value !== undefined) {
        playerData[item.flag] = value;
      }
      break;
    }

    case "flagInt": {
      playerData[item.flag] = pick(random, [0, 1, 2]);
      break;
    }

    case "level": {
      playerData[item.flag] = Math.floor(random() * (item.required + 2));
      break;
    }

    case "sceneBool": {
      save.persistentBools.push({
        SceneName: item.scene,
        ID: item.flag,
        Value: pick(random, [true, false]),
      });
      break;
    }

    case "sceneInt": {
      save.persistentInts.push({
        SceneName: item.scene,
        ID: item.flag,
        Value: pick(random, [-1, 0, 1, 2, 3]),
      });
      break;
    }

    case "geoRock": {
      save.geoRocks.push({
        SceneName: item.scene,
        ID: item.flag,
        Value: pick(random, [0, 2]),
      });
      break;
    }

    case "sceneVisited": {
      if (random() < 0.6) {
        save.scenesVisited.push(item.scene);
      }
      if (item.secrets !== undefined) {
        for (const secret of item.secrets) {
          save.persistentBools.push({
            SceneName: item.scene,
            ID: secret.id,
            Value: random() < 0.7,
          });
        }
      }
      break;
    }

    case "tool": {
      if (random() < 0.8) {
        save.savedData("Tools").push({
          Name: item.flag,
          Data: {
            IsUnlocked: random() < 0.6,
          },
        });
      }
      break;
    }

    case "collectable": {
      if (random() < 0.8) {
        save.savedData("Collectables").push({
          Name: item.flag,
          Data: {
            Amount: pick(random, [0, 1, 2, undefined]),
          },
        });
      }
      break;
    }

    case "flagValue": {
      playerData[item.flag] = pick(random, [0, item.required]);
      break;
    }

    case "highScore": {
      playerData[item.flag] = pick(random, [
        0,
        item.required - 1,
        item.required,
      ]);
      break;
    }

    case "quill": {
      playerData["hasQuill"] = random() < 0.8;
      playerData[item.flag] = pick(random, [0, 1, 2, 3]);
      break;
    }

    case "quest": {
      const state = pick(random, ["absent", "none", "accepted", "completed"]);
      if (state !== "absent") {
        save.savedData("QuestCompletionData").push({
          Name: item.flag,
          Data: {
            IsAccepted: state === "accepted" || state === "completed",
            IsCompleted: state === "completed",
          },
        });
      }
      break;
    }

    case "journal": {
      if (random() < 0.8) {
        save.journal.push({
          Name: item.flag,
          Record: {
            Kills: Math.floor(random() * (item.required + 2)),
          },
        });
      }
      break;
    }

    case "relic": {
      const state = pick(random, ["absent", "none", "collected", "deposited"]);
      if (state !== "absent") {
        save.savedData("Relics").push({
          Name: item.flag,
          Data: {
            IsCollected: state !== "none",
            IsDeposited: state === "deposited",
          },
        });
      }
      break;
    }

    case "reelbug": {
      const state = pick(random, ["absent", "caught", "deposited"]);
      if (state !== "absent") {
        save.savedData("Collectables").push({
          Name: item.flag,
          Data: {
            Amount: state === "caught" ? 1 : 0,
          },
        });
      }
      if (state === "deposited") {
        save.savedData("ReelbugsDeposited").push({
          Name: item.flag,
          Data: {
            HasSeenInRelicBoard: true,
            IsDeposited: true,
          },
        });
      }
      break;
    }

    case "materium": {
      const state = pick(random, ["absent", "none", "collected", "deposited"]);
      if (state !== "absent") {
        save.savedData("MateriumCollected").push({
          Name: item.flag,
          Data: {
            HasSeenInRelicBoard: state === "deposited",
            IsCollected: state !== "none",
          },
        });
      }
      break;
    }

    case "device": {
      const state = pick(random, ["none", "collected", "deposited"]);
      playerData[item.relatedFlag] = state === "deposited";
      save.persistentBools.push({
        SceneName: item.scene,
        ID: item.flag,
        Value: state !== "none",
      });
      break;
    }

    case "anyOf": {
      for (const check of item.anyOf) {
        // The state of the wish is set by its own item.
        if (check.type === "questAccepted") {
          continue;
        }

        setItemState(
          save,
          {
            ...item,
            ...check,
          },
          random,
        );
      }
      break;
    }
  }
}

/** Returns a raw save object, like the one the decoder produces. */
export function createSyntheticSave(
  seed: number | undefined,
  permadeathMode = 0,
): SilksongSave {
  const savedDataLists = new Map<string, SavedDataEntry[]>();
  const save: SaveBuilder = {
    playerData: {
      completionPercentage: 42,
      geo: 1234,
      permadeathMode,
      playTime: 12_345.6,
      ShellShards: 321,
    },
    savedData: (key) => {
      let list = savedDataLists.get(key);
      if (list === undefined) {
        list = [];
        savedDataLists.set(key, list);
      }
      return list;
    },
    journal: [],
    scenesVisited: [],
    persistentBools: [],
    persistentInts: [],
    geoRocks: [],
  };

  for (const key of REQUIRED_SAVED_DATA_LISTS) {
    save.savedData(key);
  }

  if (seed !== undefined) {
    // Each item has its own random numbers, so that adding or removing one does not change the
    // state of the others.
    for (const item of ALL_ITEMS) {
      const random = createRandom(`${getItemKey(item)}/${seed}/`);
      setItemState(save, item, random);
    }
  }

  const playerData: Record<string, unknown> = {
    ...save.playerData,
    EnemyJournalKillData: {
      list: save.journal,
    },
    scenesVisited: save.scenesVisited,
  };
  for (const [key, savedData] of savedDataLists) {
    playerData[key] = { savedData };
  }

  const rawSave = {
    playerData,
    sceneData: {
      geoRocks: {
        serializedList: save.geoRocks,
      },
      persistentBools: {
        serializedList: save.persistentBools,
      },
      persistentInts: {
        serializedList: save.persistentInts,
      },
    },
  };

  const { save: parsedSave, error } = parseSilksongSave(rawSave);
  if (error !== undefined) {
    throw new Error("The synthetic save is not a valid save.", {
      cause: error,
    });
  }

  return parsedSave;
}
