import type { ReadonlyRecord } from "complete-common";
import { isObject } from "complete-common";
import type { SaveAnalysis } from "./analysis/analyze-save.ts";
import { analyzeSave } from "./analysis/analyze-save.ts";
import { renderSaveHeader } from "./components/save-header.ts";
import { mainElement, uploadOverlay } from "./elements.ts";
import { refreshProgress } from "./progress-events.ts";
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

  return !isObject(saveData)
    || (await parseSilksongSave(saveData)) === undefined
    ? undefined
    : {
        saveData,
        analysis: analyzeSave(saveData),
      };
}

/**
 * Loads a save file and shows its progress. An automatic update of a watched save file keeps the
 * current progress without any error message if the file cannot be read, since the game may still
 * be writing it.
 *
 * @returns Whether the save was loaded.
 */
export async function handleSaveFile(
  file: File | undefined,
  source: "upload" | "update" = "upload",
): Promise<boolean> {
  const isUpdate = source === "update";
  const showError = (message: string) => {
    if (isUpdate) {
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

  if (isUpdate) {
    showToast("Save file updated.");
  } else {
    showToast("Save file loaded successfully!");
    uploadOverlay.classList.add("hidden");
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
