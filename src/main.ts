import { initActsDropdown } from "./components/acts-dropdown.ts";
import { initAreaFilter } from "./components/area-filter.ts";
import { initBackToTop } from "./components/back-to-top.ts";
import { initIconFallback } from "./components/icon-fallback.ts";
import { initManualMode } from "./components/manual-mode.ts";
import { initResetButton } from "./components/reset-button.ts";
import { initShowOnlyMissing } from "./components/show-only-missing.ts";
import { initShowSpoilers } from "./components/show-spoilers.ts";
import { initSidebarItems } from "./components/sidebar-items.ts";
import { initUploadSave } from "./components/upload-save.ts";
import {
  closeInfoModal,
  closeUploadModal,
  dropzone,
  fileInput,
  getHTMLElements,
  infoOverlay,
  logoLink,
  uploadOverlay,
} from "./elements.ts";
import { renderActiveTab } from "./render-tab.ts";
import { clearAllData, handleSaveFile } from "./save-data.ts";
import { initWorldMapPins } from "./tabs/map-pins.ts";
import { initRawSaveData } from "./tabs/raw-save.ts";
import { copyToClipboard, showToast } from "./utils.ts";

const WINDOWS_SAVE_PATH = String.raw`%USERPROFILE%\AppData\LocalLow\Team Cherry\Hollow Knight Silksong`;

const SAVE_PATHS: ReadonlyMap<string, string> = new Map([
  ["linux", "~/.config/unity3d/Team Cherry/Hollow Knight Silksong"],
  ["mac", "~/Library/Application Support/unity.Team-Cherry.Silksong"],
  ["steam", WINDOWS_SAVE_PATH],
  ["windows", WINDOWS_SAVE_PATH],
]);

const STEAM_CLOUD_URL =
  "https://store.steampowered.com/account/remotestorageapp/?appid=1030300";

function main() {
  document.addEventListener("DOMContentLoaded", () => {
    initComponents();
    renderActiveTab();
  });
}

function initComponents() {
  // Top-nav
  initActsDropdown();
  initAreaFilter();
  initShowOnlyMissing();
  initShowSpoilers();
  initManualMode();
  initResetButton();
  initUploadSave();
  initLogoLink();

  // Left-nav
  initSidebarItems();

  // Tabs
  initWorldMapPins();
  initRawSaveData();

  // Other
  initUploadModal();
  initInfoModal();
  initBackToTop();
  initIconFallback();
}

function initLogoLink() {
  logoLink.addEventListener("click", (e) => {
    e.preventDefault();
    clearAllData();
  });
}

function initUploadModal() {
  const closeUploadModalFunc = () => {
    uploadOverlay.classList.add("hidden");
  };

  closeUploadModal.addEventListener("click", closeUploadModalFunc);
  uploadOverlay.addEventListener("click", (e) => {
    if (e.target === uploadOverlay) {
      closeUploadModalFunc();
    }
  });

  dropzone.addEventListener("click", () => {
    fileInput.click();
  });
  dropzone.addEventListener("keydown", (e) => {
    if (!(e.key === "Enter" || e.key === " ")) {
      return;
    }

    e.preventDefault();
    fileInput.click();
  });

  for (const type of ["dragenter", "dragover"]) {
    dropzone.addEventListener(type, (e) => {
      e.preventDefault();
      e.stopPropagation();
      dropzone.classList.add("dragover");
    });
  }
  for (const type of ["dragleave", "drop"]) {
    dropzone.addEventListener(type, (e) => {
      e.preventDefault();
      e.stopPropagation();
      dropzone.classList.remove("dragover");
    });
  }

  dropzone.addEventListener("drop", (dragEvent) => {
    const { dataTransfer } = dragEvent;
    if (dataTransfer === null) {
      return;
    }

    const { files } = dataTransfer;
    const firstFile = files[0];

    // eslint-disable-next-line @typescript-eslint/no-floating-promises
    handleSaveFile(firstFile);
  });

  fileInput.addEventListener("change", () => {
    const file = fileInput.files?.[0];

    // Otherwise, choosing the same file again (e.g. after playing more) would not fire "change".
    fileInput.value = "";

    // eslint-disable-next-line @typescript-eslint/no-floating-promises
    handleSaveFile(file);
  });

  // Chrome can stop drawing the custom cursor after the native file dialog closes, so the cursor
  // style is changed and restored to make the browser apply it again.
  for (const type of ["change", "cancel"]) {
    fileInput.addEventListener(type, refreshCursor);
  }
  window.addEventListener("focus", refreshCursor);

  const pills = getHTMLElements(document, ".pill");
  for (const btn of pills) {
    btn.addEventListener("click", () => {
      const key = btn.textContent.trim().toLowerCase();
      const path = SAVE_PATHS.get(key);

      if (path === undefined) {
        if (key === "steam cloud") {
          window.open(STEAM_CLOUD_URL, "_blank", "noopener");
          return;
        }

        showToast(`No path available for: ${key}`);
        return;
      }

      // eslint-disable-next-line @typescript-eslint/no-floating-promises
      copyToClipboard(path, "Path copied to clipboard!");
    });
  }
}

function initInfoModal() {
  const closeInfoModalFunc = () => {
    infoOverlay.classList.add("hidden");
  };

  closeInfoModal.addEventListener("click", closeInfoModalFunc);
  infoOverlay.addEventListener("click", (e) => {
    if (e.target === infoOverlay) {
      closeInfoModalFunc();
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") {
      return;
    }

    closeInfoModalFunc();
    uploadOverlay.classList.add("hidden");
  });
}

function refreshCursor() {
  document.documentElement.classList.add("cursor-refresh");
  setTimeout(() => {
    document.documentElement.classList.remove("cursor-refresh");
  }, 50);
}

main();
