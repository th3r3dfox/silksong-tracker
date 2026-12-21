import { isArray } from "complete-common";

/**
 * Every value that the page keeps in `localStorage`, with its key. A key must not change, or the
 * value saved on earlier visits is lost.
 */
export const STORAGE_KEYS = {
  actFilter: "actsDropdown",
  activeTab: "activeTab",
  areaFilter: "areaFilter",
  manualMarks: "manualCollected",
  manualMode: "manualMode",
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
