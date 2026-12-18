import type { SilksongSave } from "../save-parser.ts";
import { parseSilksongSave } from "../save-parser.ts";
import type { Item } from "../types/Item.ts";
import { collectAllItems } from "./items.ts";

/**
 * Synthetic save files for tests. Each item in the data files gets a random state (missing, in
 * progress or done), so every item type and its edge cases show up without committing real saves.
 */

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
    Record: { Kills: number; HasBeenSeen: boolean };
  }>;
  scenesVisited: string[];
  persistentBools: SceneEntry[];
  persistentInts: SceneEntry[];
  geoRocks: SceneEntry[];
}

/** Park-Miller, so that a seed always produces the same save. */
function createRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 48_271) % 2_147_483_647;
    return state / 2_147_483_647;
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
    case "flag":
    case "boss": {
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
            ID: secret,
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

    case "key": {
      const flags = item.flags ?? [item.flag ?? ""];
      for (const flag of flags) {
        if (flag !== "") {
          playerData[flag] = random() < 0.5;
        }
      }
      break;
    }

    case "journal": {
      if (random() < 0.8) {
        save.journal.push({
          Name: item.flag,
          Record: {
            Kills: Math.floor(random() * (item.required + 2)),
            HasBeenSeen: true,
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
      BallowGivenKey: false,
      CollectedDustCageKey: false,
      collectedWardBossKey: false,
      collectedWardKey: false,
      completionPercentage: 42,
      geo: 1234,
      HasSlabKeyA: false,
      HasSlabKeyB: false,
      HasSlabKeyC: false,
      MerchantEnclaveSimpleKey: false,
      permadeathMode,
      playTime: 12_345.6,
      PurchasedArchitectKey: false,
      PurchasedBonebottomFaithToken: false,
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

  for (const key of [
    "Collectables",
    "MateriumCollected",
    "MementosDeposited",
    "QuestCompletionData",
    "Relics",
    "ToolEquips",
    "Tools",
  ]) {
    save.savedData(key);
  }

  if (seed !== undefined) {
    const random = createRandom(seed);
    for (const item of collectAllItems()) {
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

  const parsedSave = parseSilksongSave(rawSave);
  if (parsedSave === undefined) {
    throw new Error("The synthetic save is not a valid save.");
  }

  return parsedSave;
}
