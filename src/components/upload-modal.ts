import { runInBackground } from "../app/async.ts";
import { copyToClipboard } from "../app/clipboard.ts";
import { getHTMLElementsOfType, lazyHTMLElement } from "../app/elements.ts";
import { getDroppedFileHandle } from "../app/file-system-access.ts";
import { getDropzone } from "../app/page-elements.ts";
import {
  loadDroppedFile,
  loadUnwatchedFile,
  pickSaveFile,
} from "./save-file-watcher.ts";

const getFileInput = lazyHTMLElement("file-input", HTMLInputElement);

export function initUploadModal(): void {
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

  /** Also stops the browser from opening the file. */
  const setDragOver = (event: DragEvent, isOver: boolean) => {
    event.preventDefault();
    event.stopPropagation();
    dropzone.classList.toggle("dragover", isOver);
  };

  for (const type of ["dragenter", "dragover"] as const) {
    dropzone.addEventListener(type, (dragEvent) => {
      setDragOver(dragEvent, true);
    });
  }
  dropzone.addEventListener("dragleave", (dragEvent) => {
    setDragOver(dragEvent, false);
  });

  dropzone.addEventListener("drop", (dragEvent) => {
    setDragOver(dragEvent, false);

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
  globalThis.addEventListener("focus", refreshCursor);
}

/** Each button copies the path of the saves on a platform, from its `data-path` attribute. */
function initPlatformButtons() {
  const buttons = getHTMLElementsOfType(
    document,
    ".pill[data-path]",
    HTMLButtonElement,
  );
  for (const button of buttons) {
    button.addEventListener("click", () => {
      copyToClipboard(
        button.dataset["path"] ?? "",
        "Path copied to clipboard!",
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
