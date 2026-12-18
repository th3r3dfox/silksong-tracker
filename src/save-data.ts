import type { ReadonlyRecord } from "complete-common";
import type { SaveAnalysis } from "./analysis/analyze-save.ts";
import { analyzeSave } from "./analysis/analyze-save.ts";
import { renderSaveHeader } from "./components/save-header.ts";
import { mainElement, uploadOverlay } from "./elements.ts";
import { refreshProgress } from "./events.ts";
import { readSilksongSave } from "./save-parser.ts";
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
  const loaded = readSilksongSave(await file.arrayBuffer(), isJSON);

  // The decoded object is kept for the Raw Save tab.
  return loaded === undefined
    ? undefined
    : {
        saveData: loaded.rawSave,
        analysis: analyzeSave(loaded.save),
      };
}

/**
 * Loads a save file and shows its progress. Only an upload or a reload shows an error message if
 * the file cannot be read: an automatic update keeps the current progress, since the game may still
 * be writing the file, and the save of a previous visit that is restored on page load may be gone.
 *
 * @returns Whether the save was loaded.
 */
export async function handleSaveFile(
  file: File | undefined,
  source: "upload" | "reload" | "restore" | "update" = "upload",
): Promise<boolean> {
  const showError = (message: string) => {
    if (source === "upload" || source === "reload") {
      showToast(message);
    }
    if (source === "upload") {
      uploadOverlay.classList.remove("hidden");
    }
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

    case "reload": {
      showToast("Save file reloaded.");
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
  renderSaveHeader(undefined);

  refreshProgress();

  showToast("Data cleared.");
}
