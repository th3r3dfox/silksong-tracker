import { assertObject } from "complete-common";
import { BASE_PATH } from "./constants.ts";
import {
  completionValue,
  modeBanner,
  playtimeValue,
  rosariesValue,
  shardsValue,
  uploadOverlay,
} from "./elements.ts";
import { renderActiveTab } from "./render-tab.ts";
import { decodeSilksongSave } from "./save-decoder.ts";
import type { SilksongSave } from "./save-parser.ts";
import { getSaveFileFlags, parseSilksongSave } from "./save-parser.ts";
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

    const saveData = await parseSilksongSave(saveDataRaw);
    if (saveData === undefined) {
      showToast("Invalid or corrupted save file");
      uploadOverlay.classList.remove("hidden");
      return;
    }

    completionValue.textContent = `${saveData.playerData.completionPercentage}%`;
    const seconds = saveData.playerData.playTime;
    const hours = Math.floor(seconds / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    playtimeValue.textContent = `${hours}h ${mins}m`;
    rosariesValue.textContent = saveData.playerData.geo.toString();
    shardsValue.textContent = saveData.playerData.ShellShards.toString();

    const isSteelSoul = (
      [1, 2, 3, "On", "Dead"] as Array<string | number | undefined>
    ).includes(saveData.playerData.permadeathMode);
    setLoadedSave(
      saveDataRaw as unknown as SilksongSave,
      getSaveFileFlags(saveDataRaw),
      isSteelSoul ? "steel" : "normal",
    );

    modeBanner.innerHTML = isSteelSoul
      ? `<img src="${BASE_PATH}/assets/icons/Steel_Soul_Icon.png" alt="Steel Soul" class="mode-icon"> STEEL SOUL SAVE LOADED`
      : "NORMAL SAVE LOADED";
    modeBanner.classList.remove("hidden");
    modeBanner.classList.toggle("steel", isSteelSoul);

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

  modeBanner.classList.add("hidden");
  modeBanner.innerHTML = "";
  completionValue.textContent = "0%";
  playtimeValue.textContent = "0h 00m";
  rosariesValue.textContent = "0";
  shardsValue.textContent = "0";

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
