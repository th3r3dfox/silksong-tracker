import { isArray } from "complete-common";
import type { SaveAnalysis } from "./analysis/analyze-save.ts";
import {
  analyzeManualMarks,
  getObtainedItemKeys,
  setManualMark,
} from "./analysis/analyze-save.ts";
import { migrateManualKey } from "./analysis/items.ts";
import { getSaveAnalysis } from "./save-store.ts";

const ITEMS_LOCAL_STORAGE_KEY = "manualCollected";

let manualMode = false;

const markedItems = new Set<string>(loadMarkedItems());

/** Built from the marks on first use, then updated one entry at a time. */
let manualAnalysis:
  | { analysis: SaveAnalysis; saveAnalysis: SaveAnalysis | undefined }
  | undefined;

export function isManualMode(): boolean {
  return manualMode;
}

export function setManualMode(enabled: boolean): void {
  manualMode = enabled;
}

/**
 * The analysis to render: the manual marks in manual mode, otherwise the loaded save. Undefined
 * when there is no progress to show.
 */
export function getActiveAnalysis(): SaveAnalysis | undefined {
  return manualMode ? getManualAnalysis() : getSaveAnalysis();
}

function getManualAnalysis(): SaveAnalysis {
  const saveAnalysis = getSaveAnalysis();
  if (
    manualAnalysis !== undefined
    && manualAnalysis.saveAnalysis === saveAnalysis
  ) {
    return manualAnalysis.analysis;
  }

  const analysis = analyzeManualMarks(markedItems, saveAnalysis);
  manualAnalysis = {
    analysis,
    saveAnalysis,
  };
  return analysis;
}

export function hasManualMarks(): boolean {
  return markedItems.size > 0;
}

export function toggleManualItem(itemKey: string): void {
  const marked = !markedItems.has(itemKey);
  if (marked) {
    markedItems.add(itemKey);
  } else {
    markedItems.delete(itemKey);
  }
  saveMarkedItems();

  if (manualAnalysis !== undefined) {
    manualAnalysis = {
      ...manualAnalysis,
      analysis: setManualMark(manualAnalysis.analysis, itemKey, marked),
    };
  }
}

export function clearManualItems(): void {
  markedItems.clear();
  saveMarkedItems();
  manualAnalysis = undefined;
}

/**
 * Marks every item obtained in the loaded save, if nothing has been marked yet.
 *
 * @returns Whether any item was marked.
 */
export function copySaveProgressToMarks(): boolean {
  const saveAnalysis = getSaveAnalysis();
  const saveItemKeys =
    saveAnalysis === undefined ? [] : getObtainedItemKeys(saveAnalysis);
  if (markedItems.size > 0 || saveItemKeys.length === 0) {
    return false;
  }

  for (const itemKey of saveItemKeys) {
    markedItems.add(itemKey);
  }
  saveMarkedItems();
  manualAnalysis = undefined;
  return true;
}

function loadMarkedItems(): readonly string[] {
  const stored = localStorage.getItem(ITEMS_LOCAL_STORAGE_KEY);
  if (stored === null) {
    return [];
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(stored);
  } catch {
    return [];
  }

  return isArray(parsed)
    ? parsed
        .filter((value) => typeof value === "string")
        .map((key) => migrateManualKey(key))
    : [];
}

function saveMarkedItems() {
  localStorage.setItem(
    ITEMS_LOCAL_STORAGE_KEY,
    JSON.stringify([...markedItems]),
  );
}
