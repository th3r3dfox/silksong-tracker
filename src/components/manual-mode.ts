import { isArray } from "complete-common";
import type { SaveAnalysis } from "../analysis/analyze-save.ts";
import {
  analyzeManualMarks,
  getObtainedItemKeys,
  setManualMark,
} from "../analysis/analyze-save.ts";
import { migrateManualKey } from "../analysis/items.ts";
import { getHTMLInputElement } from "../elements.ts";
import { notifyProgressChanged } from "../progress-events.ts";
import { renderActiveTab } from "../render-tab.ts";
import { getSaveAnalysis } from "../save-store.ts";
import { showToast } from "../utils.ts";
import { initStoredCheckbox } from "./stored-checkbox.ts";

const MODE_LOCAL_STORAGE_KEY = "manualMode";
const ITEMS_LOCAL_STORAGE_KEY = "manualCollected";

const manualMode = getHTMLInputElement("manual-mode");

const markedItems = new Set<string>(loadMarkedItems());

/** Built from the marks on first use, then updated one entry at a time. */
let manualAnalysis:
  | { analysis: SaveAnalysis; saveAnalysis: SaveAnalysis | undefined }
  | undefined;

export function initManualMode(): void {
  initStoredCheckbox(manualMode, MODE_LOCAL_STORAGE_KEY, onChange);
  document.body.classList.toggle("manual-mode", manualMode.checked);
}

export function isManualMode(): boolean {
  return manualMode.checked;
}

/**
 * The analysis to render: the manual marks in manual mode, otherwise the loaded save. Undefined
 * when there is no progress to show.
 */
export function getActiveAnalysis(): SaveAnalysis | undefined {
  return isManualMode() ? getManualAnalysis() : getSaveAnalysis();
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
  onProgressChanged();
}

function onChange() {
  document.body.classList.toggle("manual-mode", manualMode.checked);

  if (manualMode.checked) {
    // If a save is loaded and nothing has been marked yet, start from the save's progress.
    const saveAnalysis = getSaveAnalysis();
    const saveItemKeys =
      saveAnalysis === undefined ? [] : getObtainedItemKeys(saveAnalysis);
    if (markedItems.size === 0 && saveItemKeys.length > 0) {
      for (const itemKey of saveItemKeys) {
        markedItems.add(itemKey);
      }
      saveMarkedItems();
      manualAnalysis = undefined;
      showToast("Manual tracking on. Your save progress was copied over.");
    } else {
      showToast("Manual tracking on. Click an item to mark it as collected.");
    }
  }

  onProgressChanged();
}

function onProgressChanged() {
  renderActiveTab();
  notifyProgressChanged();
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
