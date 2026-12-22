import type { Item } from "../types/Item.ts";
import type { SaveContext } from "./save-context.ts";
import {
  getCollectableAmount,
  getPlayerValue,
  getSaveMode,
  getSceneValue,
  hasVisited,
  isCarried,
  isQuestAccepted,
  isQuestCompleted,
  isSceneBoolSet,
  isToolUnlocked,
  toNumber,
} from "./save-context.ts";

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

export function doneIf(condition: boolean): ItemStatusResult {
  return condition ? DONE : MISSING;
}

/** For items that need a number, such as a kill count or a score, to reach a minimum. */
function countStatus(
  value: number,
  required: number,
): ItemStatusResult & { readonly value: number } {
  if (value >= required) {
    return {
      ...DONE,
      value,
    };
  }
  return {
    ...(value > 0 ? IN_PROGRESS : MISSING),
    value,
  };
}

/** For items that are carried as collectables until they are deposited or turned in. */
function carriedStatus(
  save: SaveContext | undefined,
  collectable: string,
): ItemStatusResult {
  return isCarried(save, collectable) ? COLLECTED : MISSING;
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
    return item.quests.some((quest) => isQuestCompleted(save, quest));
  }

  if (item.tools !== undefined) {
    return item.tools.some((tool) => isToolUnlocked(save, tool));
  }

  return item.collectedByDefault === true || playerDataTests !== undefined;
}

/**
 * Returns the secret areas of a room and whether each one has been revealed. The ones that do not
 * exist in the mode of the save are left out.
 */
function getSecretAreas(
  item: Item,
  save: SaveContext | undefined,
): ItemResult["secrets"] {
  if (item.type !== "sceneVisited" || item.secrets === undefined) {
    return [];
  }

  const saveMode = save === undefined ? undefined : getSaveMode(save);
  return item.secrets
    .filter(
      ({ mode }) =>
        mode === undefined || saveMode === undefined || mode === saveMode,
    )
    .map(({ id }) => ({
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

    case "collectable": {
      return isCarried(save, check.flag);
    }

    case "quest": {
      return isQuestCompleted(save, check.flag);
    }

    case "questAccepted": {
      return isQuestAccepted(save, check.flag);
    }
  }
}

/** Returns the status of an item and the number to display with it. */
function evaluateStatus(
  item: Item,
  save: SaveContext | undefined,
  secrets: ItemResult["secrets"],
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

    case "flagValue": {
      return doneIf(
        toNumber(getPlayerValue(save, item.flag)) === item.required,
      );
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
      return {
        ...doneIf(isCarried(save, item.flag)),
        value: getCollectableAmount(save, item.flag),
      };
    }

    case "tool": {
      return doneIf(isToolUnlocked(save, item.flag));
    }

    case "quest": {
      if (isCheckDone(item, save)) {
        return DONE;
      }
      return isQuestAccepted(save, item.flag) ? IN_PROGRESS : MISSING;
    }

    case "highScore": {
      return countStatus(
        toNumber(getPlayerValue(save, item.flag)),
        item.required,
      );
    }

    case "journal": {
      return countStatus(save?.journalKills.get(item.flag) ?? 0, item.required);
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

    case "reelbug": {
      return save?.reelbugsDeposited.get(item.flag)?.["IsDeposited"] === true
        ? DONE
        : carriedStatus(save, item.flag);
    }

    case "materium": {
      // The souls of the Soul Snare wish are carried as collectables until the wish is completed.
      return isMateriumCollected(item, save)
        ? DONE
        : carriedStatus(save, item.flag);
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
      return secrets.every((secret) => secret.found) ? DONE : IN_PROGRESS;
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
  const secrets = getSecretAreas(item, save);
  const { status, countsAsObtained, value } = evaluateStatus(
    item,
    save,
    secrets,
  );
  return {
    value,
    secrets,
    status,
    countsAsObtained,
  };
}
