import { isArray } from "complete-common";
import type { SilksongSave } from "../save-parser.ts";
import type { Item } from "../types/Item.ts";
import { getSecretAreas } from "./get-value.ts";

type ItemStatus = "missing" | "inProgress" | "done";

export interface ItemStatusResult {
  readonly status: ItemStatus;
  /** Whether the item counts toward its category total. */
  readonly countsAsObtained: boolean;
}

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

function toNumber(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function doneIf(condition: boolean): ItemStatusResult {
  return condition ? DONE : MISSING;
}

function isCheckDone(
  check: Extract<Item, { type: "anyOf" }>["anyOf"][number],
  value: unknown,
): boolean {
  switch (check.type) {
    // "getSaveDataValue" already compares "flagInt" values, so they are booleans here too.
    case "flag":
    case "flagInt":
    case "sceneBool":
    case "sceneVisited": {
      return value === true;
    }

    case "level": {
      return toNumber(value) >= check.required;
    }
  }
}

/** Interprets an item's value from `getSaveDataValue`. */
export function getItemResult(
  item: Item,
  value: unknown,
  saveData: SilksongSave | undefined,
  saveDataFlags: Readonly<Record<string, unknown>> | undefined,
): ItemStatusResult {
  switch (item.type) {
    case "level": {
      return doneIf(toNumber(value) >= item.required);
    }

    case "collectable": {
      return doneIf(toNumber(value) > 0);
    }

    case "quill": {
      return doneIf(
        typeof value === "number"
          && item.id === `QuillState_${value}`
          && [1, 2, 3].includes(value),
      );
    }

    case "quest": {
      if (value === "completed") {
        return DONE;
      }
      return value === "accepted" ? IN_PROGRESS : MISSING;
    }

    // Collected but not yet deposited still counts toward the category total.
    case "relic":
    case "materium":
    case "device": {
      if (value === "deposited") {
        return DONE;
      }
      return value === "collected"
        ? {
            status: "inProgress",
            countsAsObtained: true,
          }
        : MISSING;
    }

    case "journal": {
      const kills = toNumber(value);
      if (kills >= item.required) {
        return DONE;
      }
      return kills > 0 ? IN_PROGRESS : MISSING;
    }

    case "anyOf": {
      const anyOfValues: readonly unknown[] = isArray(value) ? value : [];
      return doneIf(
        item.anyOf.some((check, index) =>
          isCheckDone(check, anyOfValues[index]),
        ),
      );
    }

    case "sceneVisited": {
      const visited =
        saveData?.playerData.scenesVisited.includes(item.scene) ?? false;
      if (!visited) {
        return MISSING;
      }
      const allSecretsFound = getSecretAreas(item, saveDataFlags).every(
        (secret) => secret.found,
      );
      return allSecretsFound ? DONE : IN_PROGRESS;
    }

    default: {
      return doneIf(value === true);
    }
  }
}
