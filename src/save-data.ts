import { analyzeSave } from "./analysis/analyze-save.ts";
import { createSaveContext } from "./analysis/save-context.ts";
import { renderSaveHeader } from "./components/save-header.ts";
import { refreshProgress } from "./events.ts";
import { mainElement, uploadOverlay } from "./page-elements.ts";
import { readSilksongSave } from "./save-parser.ts";
import type { LoadedSave } from "./save-store.ts";
import { setLoadedSave } from "./save-store.ts";
import { showToast } from "./utils.ts";

type SaveFileResult =
  | { readonly save: LoadedSave; readonly error?: undefined }
  | { readonly save?: undefined; readonly error: string };

/** Reads and analyzes a save file without showing it. The error is a message for the user. */
export async function readSaveFile(file: File): Promise<SaveFileResult> {
  const isJSON = file.name.toLowerCase().endsWith(".json");

  let loaded: ReturnType<typeof readSilksongSave>;
  try {
    loaded = readSilksongSave(await file.arrayBuffer(), isJSON);
  } catch (error) {
    console.error("[save] Decode error:", error);
    return { error: "Error processing save file." };
  }

  if (loaded === undefined) {
    return { error: "Invalid or corrupted save file" };
  }

  const context = createSaveContext(loaded.save);
  return {
    save: {
      rawSave: loaded.rawSave,
      context,
      analysis: analyzeSave(context),
    },
  };
}

/** Shows the progress of a save, keeping the scroll position. */
export function showSave(save: LoadedSave, message: string): void {
  const currentScroll = mainElement.scrollTop;

  setLoadedSave(save);
  renderSaveHeader(save.analysis);
  refreshProgress();

  requestAnimationFrame(() => {
    mainElement.scrollTop = currentScroll;
  });

  showToast(message);
}

/**
 * Loads a file that the user chose, and closes the upload window if it is a valid save.
 *
 * @returns Whether the save was loaded.
 */
export async function uploadSaveFile(file: File | undefined): Promise<boolean> {
  const { save, error } =
    file === undefined
      ? { error: "No file selected." }
      : await readSaveFile(file);

  if (save === undefined) {
    showToast(error);
    uploadOverlay.classList.remove("hidden");
    return false;
  }

  showSave(save, "Save file loaded successfully!");
  uploadOverlay.classList.add("hidden");
  return true;
}

export function clearAllData(): void {
  setLoadedSave(undefined);
  renderSaveHeader(undefined);

  refreshProgress();

  showToast("Data cleared.");
}
