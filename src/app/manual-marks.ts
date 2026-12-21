import type { SaveAnalysis } from "../analysis/analyze-save.ts";
import {
  analyzeManualMarks,
  getObtainedItemKeys,
  setManualMark,
} from "../analysis/analyze-save.ts";
import { migrateManualKey } from "../analysis/migrate-manual-key.ts";
import { refreshProgress } from "./events.ts";
import { getLoadedSave } from "./save-store.ts";
import { readStoredArray, writeStoredArray } from "./storage.ts";
import { showToast } from "./toast.ts";

let manualMode = false;

/** Loaded from `localStorage` on first use. */
let markedItems: ReadonlySet<string> | undefined;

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

/** The analysis of the marks, on top of the loaded save if there is one. */
export function getManualAnalysis(): SaveAnalysis {
  const saveAnalysis = getLoadedSave()?.analysis;
  if (
    manualAnalysis !== undefined
    && manualAnalysis.saveAnalysis === saveAnalysis
  ) {
    return manualAnalysis.analysis;
  }

  const analysis = analyzeManualMarks(getMarkedItems(), saveAnalysis);
  manualAnalysis = {
    analysis,
    saveAnalysis,
  };
  return analysis;
}

export function hasManualMarks(): boolean {
  return getMarkedItems().size > 0;
}

export function toggleManualItem(itemKey: string): void {
  const items = new Set(getMarkedItems());
  const marked = !items.has(itemKey);
  if (marked) {
    items.add(itemKey);
  } else {
    items.delete(itemKey);
  }

  if (manualAnalysis !== undefined) {
    manualAnalysis = {
      ...manualAnalysis,
      analysis: setManualMark(manualAnalysis.analysis, itemKey, marked),
    };
  }

  setMarkedItems(items);
}

export function clearManualItems(): void {
  manualAnalysis = undefined;
  setMarkedItems(new Set());
}

/** Unmarks every item and shows the change. */
export function resetManualMarks(): void {
  clearManualItems();
  refreshProgress();
  showToast("Manual progress cleared.");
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
  if (hasManualMarks() || saveItemKeys.length === 0) {
    return false;
  }

  manualAnalysis = undefined;
  setMarkedItems(new Set(saveItemKeys));
  return true;
}

function getMarkedItems(): ReadonlySet<string> {
  markedItems ??= loadMarkedItems();
  return markedItems;
}

function loadMarkedItems(): ReadonlySet<string> {
  const stored = readStoredArray("manualMarks") ?? [];
  return new Set(
    stored
      .filter((value) => typeof value === "string")
      .map((key) => migrateManualKey(key)),
  );
}

function setMarkedItems(items: ReadonlySet<string>) {
  markedItems = items;
  writeStoredArray("manualMarks", [...items]);
}
