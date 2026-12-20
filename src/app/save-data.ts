import { analyzeSave } from "../analysis/analyze-save.ts";
import { createSaveContext } from "../analysis/save-context.ts";
import { readSilksongSave } from "../save-parser.ts";
import { refreshProgress } from "./events.ts";
import { mainElement } from "./page-elements.ts";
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
  refreshProgress();

  requestAnimationFrame(() => {
    mainElement.scrollTop = currentScroll;
  });

  showToast(message);
}

/** Clears the progress of the loaded save, but not the manual marks. */
export function clearLoadedSave(): void {
  setLoadedSave(undefined);
  refreshProgress();

  showToast("Data cleared.");
}
