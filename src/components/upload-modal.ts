import { getHTMLElementsOfType, lazyHTMLElement } from "../app/elements.ts";
import { getDroppedFileHandle } from "../app/file-system-access.ts";
import { getDropzone } from "../app/page-elements.ts";
import { copyToClipboard, runInBackground, showToast } from "../app/utils.ts";
import {
  loadDroppedFile,
  loadUnwatchedFile,
  pickSaveFile,
} from "./save-file-watcher.ts";
import { hideUploadOverlay, initUploadOverlay } from "./upload-overlay.ts";

const getFileInput = lazyHTMLElement("file-input", HTMLInputElement);
const getCloseUploadModalButton = lazyHTMLElement("close-upload-modal");

/** Keyed by the `data-platform` attribute of the buttons. */
const SAVE_PATHS: ReadonlyMap<string, string> = new Map([
  ["linux", "~/.config/unity3d/Team Cherry/Hollow Knight Silksong"],
  ["mac", "~/Library/Application Support/unity.Team-Cherry.Silksong"],
  [
    "windows",
    String.raw`%USERPROFILE%\AppData\LocalLow\Team Cherry\Hollow Knight Silksong`,
  ],
]);

const STEAM_CLOUD_URL =
  "https://store.steampowered.com/account/remotestorageapp/?appid=1030300";

export function initUploadModal(): void {
  getCloseUploadModalButton().addEventListener("click", hideUploadOverlay);
  initUploadOverlay();
  initDropzone();
  initFileInput();
  initPlatformButtons();
}

function initDropzone() {
  const dropzone = getDropzone();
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
}

function initFileInput() {
  const fileInput = getFileInput();
  fileInput.addEventListener("change", () => {
    const file = fileInput.files?.[0];

    // Otherwise, choosing the same file again (e.g. after playing more) would not fire "change".
    fileInput.value = "";

    runInBackground(
      loadUnwatchedFile(file),
      "[save] Failed to load the save file",
    );
  });

  // Chrome can stop drawing the custom cursor after the native file dialog closes, so the cursor
  // style is changed and restored to make the browser apply it again.
  for (const type of ["change", "cancel"]) {
    fileInput.addEventListener(type, refreshCursor);
  }
  window.addEventListener("focus", refreshCursor);
}

/** Each button copies the path of the saves on a platform, or opens the Steam Cloud page. */
function initPlatformButtons() {
  const pills = getHTMLElementsOfType(
    document,
    ".pill[data-platform]",
    HTMLButtonElement,
  );
  for (const btn of pills) {
    btn.addEventListener("click", () => {
      const platform = btn.dataset["platform"] ?? "";
      if (platform === "steam-cloud") {
        window.open(STEAM_CLOUD_URL, "_blank", "noopener");
        return;
      }

      const path = SAVE_PATHS.get(platform);
      if (path === undefined) {
        showToast(`No path available for: ${platform}`);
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
    getFileInput().click();
  }
}

function refreshCursor() {
  document.documentElement.classList.add("cursor-refresh");
  setTimeout(() => {
    document.documentElement.classList.remove("cursor-refresh");
  }, 50);
}
