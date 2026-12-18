import {
  dropzone,
  getHTMLElement,
  getHTMLElements,
  getHTMLInputElement,
  uploadOverlay,
} from "../elements.ts";
import { handleSaveFile } from "../save-data.ts";
import { copyToClipboard, runInBackground, showToast } from "../utils.ts";
import {
  forgetSaveFile,
  getDroppedFileHandle,
  loadDroppedFile,
  pickSaveFile,
} from "./save-file-watcher.ts";

const fileInput = getHTMLInputElement("fileInput");
const closeUploadModal = getHTMLElement("closeUploadModal");

const WINDOWS_SAVE_PATH = String.raw`%USERPROFILE%\AppData\LocalLow\Team Cherry\Hollow Knight Silksong`;

const SAVE_PATHS: ReadonlyMap<string, string> = new Map([
  ["linux", "~/.config/unity3d/Team Cherry/Hollow Knight Silksong"],
  ["mac", "~/Library/Application Support/unity.Team-Cherry.Silksong"],
  ["steam", WINDOWS_SAVE_PATH],
  ["windows", WINDOWS_SAVE_PATH],
]);

const STEAM_CLOUD_URL =
  "https://store.steampowered.com/account/remotestorageapp/?appid=1030300";

export function initUploadModal(): void {
  const closeUploadModalFunc = () => {
    uploadOverlay.classList.add("hidden");
  };

  closeUploadModal.addEventListener("click", closeUploadModalFunc);
  uploadOverlay.addEventListener("click", (e) => {
    if (e.target === uploadOverlay) {
      closeUploadModalFunc();
    }
  });

  dropzone.addEventListener("click", openFilePicker);
  dropzone.addEventListener("keydown", (e) => {
    if (!(e.key === "Enter" || e.key === " ")) {
      return;
    }

    e.preventDefault();
    openFilePicker();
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

    const handlePromise = getDroppedFileHandle(dataTransfer);
    const firstFile = dataTransfer.files[0];

    runInBackground(
      loadDroppedFile(firstFile, handlePromise),
      "[save] Failed to load the dropped file",
    );
  });

  fileInput.addEventListener("change", () => {
    const file = fileInput.files?.[0];

    // Otherwise, choosing the same file again (e.g. after playing more) would not fire "change".
    fileInput.value = "";

    forgetSaveFile();
    runInBackground(
      handleSaveFile(file),
      "[save] Failed to load the save file",
    );
  });

  // Chrome can stop drawing the custom cursor after the native file dialog closes, so the cursor
  // style is changed and restored to make the browser apply it again.
  for (const type of ["change", "cancel"]) {
    fileInput.addEventListener(type, refreshCursor);
  }
  window.addEventListener("focus", refreshCursor);

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      closeUploadModalFunc();
    }
  });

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

      runInBackground(
        copyToClipboard(path, "Path copied to clipboard!"),
        "Failed to copy to the clipboard",
      );
    });
  }
}

function openFilePicker() {
  if (!pickSaveFile()) {
    fileInput.click();
  }
}

function refreshCursor() {
  document.documentElement.classList.add("cursor-refresh");
  setTimeout(() => {
    document.documentElement.classList.remove("cursor-refresh");
  }, 50);
}
