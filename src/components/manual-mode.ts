import { getHTMLInputElement } from "../elements.ts";
import { renderActiveTab } from "../render-tab.ts";
import { showToast } from "../utils.ts";

const MODE_LOCAL_STORAGE_KEY = "manualMode";
const ITEMS_LOCAL_STORAGE_KEY = "manualCollected";

const manualMode = getHTMLInputElement("manual-mode");

const markedItems = new Set<string>(loadMarkedItems());

let getSaveUnlockedItemKeys: () => readonly string[] = () => [];

export function initManualMode(
  getUnlockedItemKeysFromSave: () => readonly string[],
): void {
  getSaveUnlockedItemKeys = getUnlockedItemKeysFromSave;
  manualMode.addEventListener("change", onChange);

  // Restore the previous state of the checkbox from `localStorage`.
  manualMode.checked = localStorage.getItem(MODE_LOCAL_STORAGE_KEY) === "true";
  document.body.classList.toggle("manual-mode", manualMode.checked);
}

export function isManualMode(): boolean {
  return manualMode.checked;
}

export function isManuallyMarked(itemKey: string): boolean {
  return markedItems.has(itemKey);
}

export function toggleManualItem(itemKey: string): void {
  if (markedItems.has(itemKey)) {
    markedItems.delete(itemKey);
  } else {
    markedItems.add(itemKey);
  }
  saveMarkedItems();
}

export function clearManualItems(): void {
  markedItems.clear();
  saveMarkedItems();
  onProgressChanged();
}

function onChange() {
  localStorage.setItem(MODE_LOCAL_STORAGE_KEY, manualMode.checked.toString());
  document.body.classList.toggle("manual-mode", manualMode.checked);

  if (manualMode.checked) {
    // If a save is loaded and nothing has been marked yet, start from the save's progress.
    const saveItemKeys = getSaveUnlockedItemKeys();
    if (markedItems.size === 0 && saveItemKeys.length > 0) {
      for (const itemKey of saveItemKeys) {
        markedItems.add(itemKey);
      }
      saveMarkedItems();
      showToast("Manual tracking on. Your save progress was copied over.");
    } else {
      showToast("Manual tracking on. Click an item to mark it as collected.");
    }
  }

  onProgressChanged();
}

function onProgressChanged() {
  renderActiveTab();
  globalThis.dispatchEvent(new Event("manual-progress-changed"));
}

function loadMarkedItems(): readonly string[] {
  const stored = localStorage.getItem(ITEMS_LOCAL_STORAGE_KEY);
  if (stored === null) {
    return [];
  }

  try {
    const parsed: unknown = JSON.parse(stored);
    return Array.isArray(parsed)
      ? parsed.filter((value) => typeof value === "string")
      : [];
  } catch {
    return [];
  }
}

function saveMarkedItems() {
  localStorage.setItem(
    ITEMS_LOCAL_STORAGE_KEY,
    JSON.stringify([...markedItems]),
  );
}
