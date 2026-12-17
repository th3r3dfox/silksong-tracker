import { assertObject } from "complete-common";
import { analyzeSave } from "./analysis/analyze-save.ts";
import { renderSaveHeader } from "./components/save-header.ts";
import { uploadOverlay } from "./elements.ts";
import { renderActiveTab } from "./render-tab.ts";
import { decodeSilksongSave } from "./save-decoder.ts";
import { parseSilksongSave } from "./save-parser.ts";
import { clearLoadedSave, setLoadedSave } from "./save-store.ts";
import { showToast } from "./utils.ts";

export async function handleSaveFile(file: File | undefined): Promise<void> {
  try {
    if (file === undefined) {
      showToast("No file selected.");
      uploadOverlay.classList.remove("hidden");
      return;
    }

    const scrollContainer = document.querySelector("main");
    const currentScroll = scrollContainer ? scrollContainer.scrollTop : 0;

    const buffer = await file.arrayBuffer();
    const isJSON = file.name.toLowerCase().endsWith(".json");

    const saveDataRaw: unknown = isJSON
      ? JSON.parse(new TextDecoder("utf8").decode(buffer))
      : decodeSilksongSave(buffer);

    assertObject(
      saveDataRaw,
      "Failed to convert the decrypted save file to an object.",
    );

    if ((await parseSilksongSave(saveDataRaw)) === undefined) {
      showToast("Invalid or corrupted save file");
      uploadOverlay.classList.remove("hidden");
      return;
    }

    const analysis = analyzeSave(saveDataRaw);
    setLoadedSave(saveDataRaw, analysis);
    renderSaveHeader(analysis);

    renderActiveTab();
    globalThis.dispatchEvent(new Event("save-data-changed"));

    if (scrollContainer) {
      requestAnimationFrame(() => {
        scrollContainer.scrollTop = currentScroll;
      });
    }

    showToast("Save file loaded successfully!");
    uploadOverlay.classList.add("hidden");
  } catch (error) {
    console.error("[save] Decode error:", error);
    showToast("Error processing save file.");
    uploadOverlay.classList.remove("hidden");
  }
}

export function clearAllData(): void {
  clearLoadedSave();

  const cleanUrl = globalThis.location.origin + globalThis.location.pathname;
  globalThis.history.pushState({}, "", cleanUrl);

  renderSaveHeader(undefined);

  const fileInput = document.querySelector<HTMLInputElement>("#fileInput");
  if (fileInput) {
    fileInput.value = "";
  }

  globalThis.dispatchEvent(new Event("save-data-changed"));

  try {
    renderActiveTab();
  } catch (error) {
    console.warn("Reset render executed on current tab", error);
  }

  showToast("Data cleared.");
}
