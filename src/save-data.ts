import type { ReadonlyRecord } from "complete-common";
import { isObject } from "complete-common";
import type { SaveAnalysis } from "./analysis/analyze-save.ts";
import { analyzeSave } from "./analysis/analyze-save.ts";
import { renderSaveHeader } from "./components/save-header.ts";
import { fileInput, uploadOverlay } from "./elements.ts";
import { notifyProgressChanged } from "./progress-events.ts";
import { renderActiveTab } from "./render-tab.ts";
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

export async function handleSaveFile(file: File | undefined): Promise<void> {
  if (file === undefined) {
    showToast("No file selected.");
    uploadOverlay.classList.remove("hidden");
    return;
  }

  const scrollContainer = document.querySelector("main");
  const currentScroll = scrollContainer?.scrollTop ?? 0;

  let loaded: Awaited<ReturnType<typeof loadSaveFile>>;
  try {
    loaded = await loadSaveFile(file);
  } catch (error) {
    console.error("[save] Decode error:", error);
    showToast("Error processing save file.");
    uploadOverlay.classList.remove("hidden");
    return;
  }

  if (loaded === undefined) {
    showToast("Invalid or corrupted save file");
    uploadOverlay.classList.remove("hidden");
    return;
  }

  setLoadedSave(loaded.saveData, loaded.analysis);
  renderSaveHeader(loaded.analysis);

  renderActiveTab();
  notifyProgressChanged();

  if (scrollContainer !== null) {
    requestAnimationFrame(() => {
      scrollContainer.scrollTop = currentScroll;
    });
  }

  showToast("Save file loaded successfully!");
  uploadOverlay.classList.add("hidden");
}

export function clearAllData(): void {
  clearLoadedSave();

  const cleanUrl = globalThis.location.origin + globalThis.location.pathname;
  globalThis.history.pushState({}, "", cleanUrl);

  renderSaveHeader(undefined);

  fileInput.value = "";

  renderActiveTab();
  notifyProgressChanged();

  showToast("Data cleared.");
}
