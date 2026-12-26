import { includes, isArray } from "complete-common";

/**
 * Every value that the page keeps in `localStorage`, with its key. A key must not change, or the
 * value saved on earlier visits is lost.
 */
export const STORAGE_KEYS = {
  actFilter: "actsDropdown",
  activeTab: "activeTab",
  areaFilter: "areaFilter",
  dlcFilter: "dlcFilter",
  manualMarks: "manualCollected",
  manualMode: "manualMode",
  /** The DLCs of the game version of the last save. */
  saveDLCs: "saveDLCs",
  showOnlyMissing: "showOnlyMissing",
  showSpoilers: "showSpoilers",
} as const;

export type StoredValue = keyof typeof STORAGE_KEYS;

/** Returns undefined if the value is missing or the browser does not allow reading it. */
export function readStoredString(value: StoredValue): string | undefined {
  let stored: string | null;
  try {
    stored = localStorage.getItem(STORAGE_KEYS[value]);
  } catch (error) {
    console.warn(`Failed to read "${value}" from localStorage:`, error);
    return undefined;
  }
  return stored ?? undefined;
}

/** Returns undefined if the value is missing, is not valid JSON or is not an array. */
export function readStoredArray(
  value: StoredValue,
): readonly unknown[] | undefined {
  const stored = readStoredString(value);
  if (stored === undefined) {
    return undefined;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(stored);
  } catch {
    return undefined;
  }

  return isArray(parsed) ? parsed : undefined;
}

/** Returns undefined if the value is missing or is not one of the choices. */
export function readStoredChoice<T extends string>(
  value: StoredValue,
  choices: readonly T[],
): T | undefined {
  const stored = readStoredString(value);
  return stored !== undefined && includes(choices, stored) ? stored : undefined;
}

/** Returns undefined if the value is missing, or if any element is not one of the choices. */
export function readStoredChoices<T>(
  value: StoredValue,
  choices: readonly T[],
): readonly T[] | undefined {
  const stored = readStoredArray(value);
  return stored?.every((element) => includes(choices, element)) === true
    ? stored
    : undefined;
}

/** Logs a warning if the browser does not allow storing it, such as when its storage is full. */
export function writeStoredString(value: StoredValue, text: string): void {
  try {
    localStorage.setItem(STORAGE_KEYS[value], text);
  } catch (error) {
    console.warn(`Failed to write "${value}" to localStorage:`, error);
  }
}

export function writeStoredArray(
  value: StoredValue,
  array: readonly unknown[],
): void {
  writeStoredString(value, JSON.stringify(array));
}
