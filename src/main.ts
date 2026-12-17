import { initActsDropdown } from "./components/acts-dropdown.ts";
import { initBackToTop } from "./components/back-to-top.ts";
import { initIconFallback } from "./components/icon-fallback.ts";
import {
  clearManualItems,
  initManualMode,
  isManualMode,
} from "./components/manual-mode.ts";
import { initShowOnlyMissing } from "./components/show-only-missing.ts";
import { initShowSpoilers } from "./components/show-spoilers.ts";
import { initSidebarItems } from "./components/sidebar-items.ts";
import { initUploadSave } from "./components/upload-save.ts";
import {
  clearDataBtn,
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
import { showToast } from "./utils.ts";

const WINDOWS_SAVE_PATH = String.raw`%USERPROFILE%\AppData\LocalLow\Team Cherry\Hollow Knight Silksong`;

const SAVE_PATHS: ReadonlyMap<string, string> = new Map([
  ["windows", WINDOWS_SAVE_PATH],
  ["mac", "~/Library/Application Support/unity.Team-Cherry.Silksong"],
  ["linux", "~/.config/unity3d/Team Cherry/Hollow Knight Silksong"],
  ["steam", WINDOWS_SAVE_PATH],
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
  initShowOnlyMissing();
  initShowSpoilers();
  initManualMode();
  initUploadSave();
  initHeaderButtons();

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

function initHeaderButtons() {
  logoLink.addEventListener("click", (e) => {
    e.preventDefault();
    clearAllData();
  });

  clearDataBtn.addEventListener("click", (e) => {
    e.preventDefault();

    if (isManualMode()) {
      // eslint-disable-next-line no-alert
      const confirmed = globalThis.confirm(
        "Unmark every item you marked by hand? This cannot be undone.",
      );
      if (confirmed) {
        clearManualItems();
        showToast("Manual progress cleared.");
      }
      return;
    }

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
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      fileInput.click();
    }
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
    // eslint-disable-next-line @typescript-eslint/no-floating-promises
    handleSaveFile(file);
  });

  const pills = getHTMLElements(document, ".pill");
  for (const btn of pills) {
    btn.addEventListener("click", () => {
      const key = btn.textContent.trim().toLowerCase();
      const path = SAVE_PATHS.get(key);

      if (path === undefined) {
        if (key === "steam cloud") {
          window.open(STEAM_CLOUD_URL, "_blank");
          return;
        }

        showToast(`❌ No path available for: ${key}`);
        return;
      }

      navigator.clipboard
        .writeText(path)
        .then(() => {
          showToast("📋 Path copied to clipboard!");
        })
        .catch((error: unknown) => {
          console.error("Clipboard error:", error);
          showToast("❌ Unable to copy path.");
        });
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
    if (e.key === "Escape") {
      closeInfoModalFunc();
      uploadOverlay.classList.add("hidden");
    }
  });
}

main();
