import { z } from "zod";
import { analyzeSaveData } from "../analysis/analyze-save.ts";
import { readSilksongSave } from "../save-parser.ts";
import type { Result } from "../types/Result.ts";
import { refreshProgress } from "./events.ts";
import { getMainElement } from "./page-elements.ts";
import type { LoadedSave } from "./save-store.ts";
import { setLoadedSave } from "./save-store.ts";
import { showToast } from "./toast.ts";

/** The error is a message for the user. */
type SaveFileResult = Result<{ save: LoadedSave }, string>;

/** Throws if the file cannot be read or analyzed. */
async function analyzeSaveFile(file: File): Promise<SaveFileResult> {
  const { rawSave, save, error } = readSilksongSave(
    await file.arrayBuffer(),
    file.name,
  );
  if (error !== undefined) {
    console.error(`[save] Invalid save file:\n${z.prettifyError(error)}`);
    return { error: "Invalid or corrupted save file" };
  }

  return {
    save: {
      rawSave,
      ...analyzeSaveData(save),
    },
  };
}

/** Reads and analyzes a save file without showing it. The error is a message for the user. */
export async function readSaveFile(file: File): Promise<SaveFileResult> {
  try {
    return await analyzeSaveFile(file);
  } catch (error) {
    console.error("[save] Failed to read the save file:", error);
    return { error: "Error processing save file." };
  }
}

/** Shows the progress of a save, keeping the scroll position. */
export function showSave(save: LoadedSave, message: string): void {
  const mainElement = getMainElement();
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
