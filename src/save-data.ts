import type { ReadonlyRecord } from "complete-common";
import { isObject } from "complete-common";
import type { SaveAnalysis } from "./analysis/analyze-save.ts";
import { analyzeSave } from "./analysis/analyze-save.ts";
import { renderSaveHeader } from "./components/save-header.ts";
import { mainElement, uploadOverlay } from "./elements.ts";
import { refreshProgress } from "./events.ts";
import { decodeSilksongSave } from "./save-decoder.ts";
import { parseSilksongSave } from "./save-parser.ts";
import { clearLoadedSave, setLoadedSave } from "./save-store.ts";
import { showToast } from "./utils.ts";

/** Returns undefined if the file is not a valid save. Throws if it cannot be decoded. */
async function loadSaveFile(
  file: File,
): Promise<
  | { saveData: ReadonlyRecord<string, unknown>; analysis: SaveAnalysis }
  | undefined
> {
  const isJSON = file.name.toLowerCase().endsWith(".json");
  const saveData: unknown = isJSON
    ? JSON.parse(await file.text())
    : decodeSilksongSave(await file.arrayBuffer());

  const save = parseSilksongSave(saveData);

  // The decoded object is kept for the Raw Save tab, since parsing does not keep the key order.
  return save === undefined || !isObject(saveData)
    ? undefined
    : {
        saveData,
        analysis: analyzeSave(save),
      };
}

/**
 * Loads a save file and shows its progress. Only an upload shows an error message if the file
 * cannot be read: an automatic update keeps the current progress, since the game may still be
 * writing the file, and the save of a previous visit that is restored on page load may be gone.
 *
 * @returns Whether the save was loaded.
 */
export async function handleSaveFile(
  file: File | undefined,
  source: "upload" | "restore" | "update" = "upload",
): Promise<boolean> {
  const showError = (message: string) => {
    if (source !== "upload") {
      return;
    }

    showToast(message);
    uploadOverlay.classList.remove("hidden");
  };

  if (file === undefined) {
    showError("No file selected.");
    return false;
  }

  const currentScroll = mainElement.scrollTop;

  let loaded: Awaited<ReturnType<typeof loadSaveFile>>;
  try {
    loaded = await loadSaveFile(file);
  } catch (error) {
    console.error("[save] Decode error:", error);
    showError("Error processing save file.");
    return false;
  }

  if (loaded === undefined) {
    showError("Invalid or corrupted save file");
    return false;
  }

  setLoadedSave(loaded.saveData, loaded.analysis);
  renderSaveHeader(loaded.analysis);

  refreshProgress();

  requestAnimationFrame(() => {
    mainElement.scrollTop = currentScroll;
  });

  switch (source) {
    case "upload": {
      showToast("Save file loaded successfully!");
      uploadOverlay.classList.add("hidden");
      break;
    }

    case "restore": {
      showToast("Loaded your last save file.");
      break;
    }

    case "update": {
      showToast("Save file updated.");
      break;
    }
  }

  return true;
}

export function clearAllData(): void {
  clearLoadedSave();

  const cleanUrl = globalThis.location.origin + globalThis.location.pathname;
  globalThis.history.pushState({}, "", cleanUrl);

  renderSaveHeader(undefined);

  refreshProgress();

  showToast("Data cleared.");
}
