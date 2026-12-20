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

export function readStoredString(value: StoredValue): string | undefined {
  return localStorage.getItem(STORAGE_KEYS[value]) ?? undefined;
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

export function writeStoredString(value: StoredValue, text: string): void {
  localStorage.setItem(STORAGE_KEYS[value], text);
}

export function writeStoredArray(
  value: StoredValue,
  array: readonly unknown[],
): void {
  writeStoredString(value, JSON.stringify(array));
}
