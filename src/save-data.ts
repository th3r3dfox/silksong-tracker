import { analyzeSave } from "./analysis/analyze-save.ts";
import { createSaveContext } from "./analysis/save-context.ts";
import { renderSaveHeader } from "./components/save-header.ts";
import { mainElement, uploadOverlay } from "./elements.ts";
import { refreshProgress } from "./events.ts";
import { readSilksongSave } from "./save-parser.ts";
import type { LoadedSave } from "./save-store.ts";
import { setLoadedSave } from "./save-store.ts";
import { showToast } from "./utils.ts";

/** Returns undefined if the file is not a valid save. Throws if it cannot be decoded. */
async function loadSaveFile(file: File): Promise<LoadedSave | undefined> {
  const isJSON = file.name.toLowerCase().endsWith(".json");
  const loaded = readSilksongSave(await file.arrayBuffer(), isJSON);

  if (loaded === undefined) {
    return undefined;
  }

  const context = createSaveContext(loaded.save);
  return {
    rawSave: loaded.rawSave,
    context,
    analysis: analyzeSave(context),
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

  let loaded: LoadedSave | undefined;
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

  setLoadedSave(loaded);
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
  setLoadedSave(undefined);
  renderSaveHeader(undefined);

  refreshProgress();

  showToast("Data cleared.");
}
