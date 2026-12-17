import type { SilksongSave } from "../save-parser.ts";
import type { Item } from "../types/Item.ts";
import { getSecretAreas } from "./get-value.ts";

/** Whether an item counts toward its category total, given its value from `getSaveDataValue`. */
export function getUnlocked(
  item: Item,
  value: unknown,
  saveData: SilksongSave | undefined,
  saveDataFlags: Record<string, unknown> | undefined,
): boolean {
  if (item.type === "quest") {
    return value === "completed" || value === true;
  }

  if (item.type === "level") {
    const numberValue = typeof value === "number" ? value : 0;
    return numberValue >= item.required;
  }

  if (item.type === "collectable") {
    const numberValue = typeof value === "number" ? value : 0;
    return numberValue > 0;
  }

  if (item.type === "quill" && typeof value === "number") {
    return item.id === `QuillState_${value}` && [1, 2, 3].includes(value);
  }

  if (item.type === "journal") {
    // Fix: count as complete if numeric progress >= required OR if value is boolean true
    const numberValue = typeof value === "number" ? value : 0;
    const { required } = item;
    return numberValue >= required || value === true;
  }

  if (item.type === "anyOf") {
    const anyOfResults: unknown[] = Array.isArray(value) ? value : [];
    return item.anyOf.some((check, index) => {
      const someValue = anyOfResults[index];

      const evaluateCheck = (): boolean => {
        switch (check.type) {
          case "flag":
          case "sceneBool":
          case "sceneVisited": {
            return someValue === true;
          }

          case "flagInt": {
            return typeof someValue === "number" ? someValue >= 1 : false;
          }

          case "level": {
            const current = typeof someValue === "number" ? someValue : 0;
            return current >= check.required;
          }
        }
      };

      return evaluateCheck();
    });
  }

  if (item.type === "key") {
    return value === true;
  }

  if (item.type === "sceneVisited") {
    const visitedScenes = saveData?.playerData.scenesVisited ?? [];

    return (
      Array.isArray(visitedScenes)
      && visitedScenes.includes(item.scene)
      && getSecretAreas(item, saveDataFlags).every((secret) => secret.found)
    );
  }

  return value === true || value === "collected" || value === "deposited";
}

/** Computes whether an item is done or in progress, given its value from `getSaveDataValue`. */
export function getItemStatus(
  item: Item,
  value: unknown,
  saveData: SilksongSave | undefined,
  saveDataFlags: Record<string, unknown> | undefined,
): { isDone: boolean; isAccepted: boolean } {
  let isDone: boolean;
  let isAccepted = false;

  switch (item.type) {
    case "level": {
      const current = Number.isFinite(Number(value)) ? Number(value) : 0;
      isDone = current >= item.required;
      break;
    }

    case "collectable": {
      const current = Number.isFinite(Number(value)) ? Number(value) : 0;
      isDone = current > 0;
      break;
    }

    case "quill": {
      isDone =
        typeof value === "number"
        && item.id === `QuillState_${value}`
        && [1, 2, 3].includes(value);
      break;
    }

    case "quest": {
      isDone = value === "completed" || value === true;
      isAccepted = value === "accepted";
      break;
    }

    case "relic":
    case "materium":
    case "device": {
      isDone = value === "deposited";
      isAccepted = value === "collected";
      break;
    }

    case "journal": {
      const current = Number.isFinite(Number(value)) ? Number(value) : 0;
      const { required } = item;
      isDone = current >= required;
      isAccepted = current > 0 && current < required;
      break;
    }

    case "anyOf": {
      const anyOfResults: unknown[] = Array.isArray(value) ? value : [];
      isDone = item.anyOf.some((check, index) => {
        const someValue = anyOfResults[index];

        const evaluateCheck = (): boolean => {
          switch (check.type) {
            case "flag":
            case "sceneBool":
            case "sceneVisited": {
              return someValue === true;
            }

            case "flagInt": {
              return typeof someValue === "number" ? someValue >= 1 : false;
            }

            case "level": {
              const current = Number.isFinite(Number(someValue))
                ? Number(someValue)
                : 0;
              return current >= check.required;
            }
          }
        };

        return evaluateCheck();
      });
      break;
    }

    case "key": {
      isDone = value === true;
      break;
    }

    case "sceneVisited": {
      const visitedScenes = saveData?.playerData.scenesVisited ?? [];
      const visited =
        Array.isArray(visitedScenes) && visitedScenes.includes(item.scene);
      const allSecretsFound = getSecretAreas(item, saveDataFlags).every(
        (secret) => secret.found,
      );
      isDone = visited && allSecretsFound;
      isAccepted = visited && !allSecretsFound;
      break;
    }

    default: {
      isDone = value === true;
      break;
    }
  }

  return { isDone, isAccepted };
}
