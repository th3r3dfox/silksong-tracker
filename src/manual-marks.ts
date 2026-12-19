import type { SaveAnalysis } from "./analysis/analyze-save.ts";
import {
  analyzeManualMarks,
  getObtainedItemKeys,
  setManualMark,
} from "./analysis/analyze-save.ts";
import { migrateManualKey } from "./analysis/migrate-manual-key.ts";
import { getOutOfReachItemKeys } from "./analysis/reachability.ts";
import { getLoadedSave } from "./save-store.ts";
import { readStoredArray } from "./utils.ts";

const ITEMS_LOCAL_STORAGE_KEY = "manualCollected";

let manualMode = false;

const markedItems = new Set<string>(loadMarkedItems());

/** Built from the marks on first use, then updated one entry at a time. */
let manualAnalysis:
  | { analysis: SaveAnalysis; saveAnalysis: SaveAnalysis | undefined }
  | undefined;

/** A new analysis is built whenever the save or the marks change, so the keys never get stale. */
const outOfReachCache = new WeakMap<SaveAnalysis, ReadonlySet<string>>();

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
  return manualMode ? getManualAnalysis() : getLoadedSave()?.analysis;
}

/** The keys of the items that the active analysis cannot reach yet, computed once per analysis. */
export function getActiveOutOfReachKeys(): ReadonlySet<string> | undefined {
  const analysis = getActiveAnalysis();
  if (analysis === undefined) {
    return undefined;
  }

  let keys = outOfReachCache.get(analysis);
  if (keys === undefined) {
    keys = getOutOfReachItemKeys(analysis, getLoadedSave()?.context);
    outOfReachCache.set(analysis, keys);
  }
  return keys;
}

function getManualAnalysis(): SaveAnalysis {
  const saveAnalysis = getLoadedSave()?.analysis;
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
  const saveAnalysis = getLoadedSave()?.analysis;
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
  const stored = readStoredArray(ITEMS_LOCAL_STORAGE_KEY) ?? [];
  return stored
    .filter((value) => typeof value === "string")
    .map((key) => migrateManualKey(key));
}

function saveMarkedItems() {
  localStorage.setItem(
    ITEMS_LOCAL_STORAGE_KEY,
    JSON.stringify([...markedItems]),
  );
}
