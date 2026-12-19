// Chromium browsers can keep a handle to the save file that was opened, so that it can be read
// again later. This is used to reload the save with one click (even after the page is reopened) and
// to update the progress automatically whenever the game writes the save.

import { getHTMLElementOfType } from "../elements.ts";
import {
  deleteStoredSaveFileHandle,
  getStoredSaveFileHandle,
  storeSaveFileHandle,
} from "../file-handle-store.ts";
import type { ShowOpenFilePicker } from "../file-system-access.ts";
import {
  getShowOpenFilePicker,
  hasReadPermission,
  pickSaveFileHandle,
} from "../file-system-access.ts";
import {
  clearAllData,
  readSaveFile,
  showSave,
  uploadSaveFile,
} from "../save-data.ts";
import { runInBackground, showToast } from "../utils.ts";

/** How often the save file is checked for changes. */
const POLL_INTERVAL_MS = 2000;

const reloadSaveButton = getHTMLElementOfType("reload-save", HTMLButtonElement);

let watchedHandle: FileSystemFileHandle | undefined;
let lastModified: number | undefined;
let pollTimer: number | undefined;
let checking = false;

function setWatchedHandle(handle: FileSystemFileHandle | undefined) {
  watchedHandle = handle;
  lastModified = undefined;
  reloadSaveButton.classList.toggle("hidden", handle === undefined);
  reloadSaveButton.title =
    handle === undefined
      ? ""
      : `Reload ${handle.name}. It also updates by itself when the game saves, while this page is open.`;
}

/** Starts checking a file that was just read for changes. */
function watchFile(file: File) {
  ({ lastModified } = file);
  startPolling();
}

function startPolling() {
  stopPolling();
  pollTimer = globalThis.setInterval(() => {
    runInBackground(
      checkForChanges(),
      "[save] Failed to check the save file for changes",
    );
  }, POLL_INTERVAL_MS);
}

function stopPolling() {
  if (pollTimer === undefined) {
    return;
  }

  globalThis.clearInterval(pollTimer);
  pollTimer = undefined;
}

async function loadIfChanged(handle: FileSystemFileHandle) {
  const file = await handle.getFile();

  // Another file may have been opened, or the save cleared, while the file was being read.
  if (watchedHandle !== handle || file.lastModified === lastModified) {
    return;
  }

  ({ lastModified } = file);
  const { save } = await readSaveFile(file);

  // An invalid save is ignored, since the game may still be writing the file.
  if (save !== undefined && watchedHandle === handle) {
    showSave(save, "Save file updated.");
  }
}

/** Loads the watched file if it changed since it was last read. */
async function checkForChanges() {
  const handle = watchedHandle;
  if (handle === undefined || pollTimer === undefined || checking) {
    return;
  }

  checking = true;
  try {
    await loadIfChanged(handle);
  } catch (error) {
    // The game may be replacing the file, so it is checked again on the next tick.
    console.warn("[save] Failed to read the watched save file:", error);
  } finally {
    checking = false;
  }
}

/**
 * Reads the save from a handle and watches it if it is a valid save. Otherwise, the previous file
 * is still watched, since its progress is still shown.
 */
async function loadFromHandle(handle: FileSystemFileHandle) {
  let file: File;
  try {
    file = await handle.getFile();
  } catch (error) {
    console.error("[save] Failed to read the save file:", error);
    showToast("The save file could not be read. Please upload it again.");
    return;
  }

  const loaded = await uploadSaveFile(file);
  if (!loaded) {
    return;
  }

  setWatchedHandle(handle);
  watchFile(file);
  runInBackground(
    storeSaveFileHandle(handle),
    "[save] Failed to store the save file handle",
  );
}

/**
 * Reads the watched file again. If that fails, the file is still watched, since the game may be in
 * the middle of writing it.
 */
async function reloadSaveFile() {
  const handle = watchedHandle;
  if (handle === undefined) {
    return;
  }

  if (!(await hasReadPermission(handle, true))) {
    showToast("Permission to read the save file was not given.");
    return;
  }

  // Another file may have been opened while the browser was asking for permission.
  if (watchedHandle !== handle) {
    return;
  }

  startPolling();

  let file: File;
  try {
    file = await handle.getFile();
  } catch (error) {
    console.error("[save] Failed to read the save file:", error);
    showToast("The save file could not be read. Please try again.");
    return;
  }

  const { save, error } = await readSaveFile(file);

  // The same may have happened, or the save may have been cleared, while the file was being read.
  if (watchedHandle !== handle) {
    return;
  }

  if (save === undefined) {
    showToast(error);
    return;
  }

  showSave(save, "Save file reloaded.");
  watchFile(file);
}

/** Stops watching the save file and forgets it, such as when another file is loaded. */
function forgetSaveFile() {
  stopPolling();
  setWatchedHandle(undefined);
  runInBackground(
    deleteStoredSaveFileHandle(),
    "[save] Failed to forget the save file handle",
  );
}

async function openPickedFile(showOpenFilePicker: ShowOpenFilePicker) {
  const handle = await pickSaveFileHandle(showOpenFilePicker);
  if (handle !== undefined) {
    await loadFromHandle(handle);
  }
}

/**
 * Opens the file picker of the File System Access API.
 *
 * @returns False if the browser does not support it, in which case the regular file input must be
 *          used.
 */
export function pickSaveFile(): boolean {
  const showOpenFilePicker = getShowOpenFilePicker();
  if (showOpenFilePicker === undefined) {
    return false;
  }

  runInBackground(
    openPickedFile(showOpenFilePicker),
    "[save] Failed to open the picked file",
  );
  return true;
}

/** Loads and watches a dropped file, or loads it once if the browser cannot keep a handle to it. */
export async function loadDroppedFile(
  file: File | undefined,
  handlePromise: Promise<FileSystemHandle | null> | undefined,
): Promise<void> {
  const handle = await handlePromise;
  if (handle instanceof FileSystemFileHandle) {
    await loadFromHandle(handle);
    return;
  }

  await loadUnwatchedFile(file);
}

/**
 * Loads a file that the browser cannot keep a handle to, and stops watching the previous one if the
 * new one is a valid save.
 */
export async function loadUnwatchedFile(file: File | undefined): Promise<void> {
  if (await uploadSaveFile(file)) {
    forgetSaveFile();
  }
}

/** Forgets the save file and clears its progress. */
export function clearSaveFile(): void {
  forgetSaveFile();
  clearAllData();
}

export function initSaveFileWatcher(): void {
  reloadSaveButton.addEventListener("click", () => {
    runInBackground(reloadSaveFile(), "[save] Failed to reload the save file");
  });

  // Background tabs only run timers about once a minute, so check as soon as the tab is shown.
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      runInBackground(
        checkForChanges(),
        "[save] Failed to check the save file for changes",
      );
    }
  });

  if (getShowOpenFilePicker() === undefined) {
    return;
  }

  runInBackground(
    restoreStoredHandle(),
    "[save] Failed to restore the save file",
  );
}

/** Shows the Reload button for the save file of a previous visit, and loads it if possible. */
async function restoreStoredHandle() {
  let handle: FileSystemFileHandle | undefined;
  try {
    handle = await getStoredSaveFileHandle();
  } catch (error) {
    console.error("[save] Failed to get the stored save file:", error);
    return;
  }

  if (handle === undefined || watchedHandle !== undefined) {
    return;
  }

  setWatchedHandle(handle);
  try {
    await loadStoredSave(handle);
  } catch (error) {
    console.warn("[save] Failed to load the stored save file:", error);
  }
}

/**
 * Loads the save of a previous visit if the browser still allows reading it (e.g. the user chose
 * "Allow on every visit"). Otherwise, the Reload button asks for permission when it is clicked.
 */
async function loadStoredSave(handle: FileSystemFileHandle) {
  if (!(await hasReadPermission(handle, false))) {
    return;
  }

  const file = await handle.getFile();
  const { save } = await readSaveFile(file);

  // Another file may have been opened in the meantime.
  if (save === undefined || watchedHandle !== handle) {
    return;
  }

  showSave(save, "Loaded your last save file.");
  watchFile(file);
}
