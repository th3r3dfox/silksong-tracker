// Chromium browsers can keep a handle to the save file that was opened, so that it can be read
// again later. This is used to reload the save with one click (even after the page is reopened) and
// to update the progress automatically whenever the game writes the save.

import { runInBackground } from "../app/async.ts";
import { lazyHTMLElement } from "../app/elements.ts";
import {
  deleteStoredSaveFileHandle,
  getStoredSaveFileHandle,
  storeSaveFileHandle,
} from "../app/file-handle-store.ts";
import { FilePoller } from "../app/file-poller.ts";
import type { ShowOpenFilePicker } from "../app/file-system-access.ts";
import {
  getShowOpenFilePicker,
  hasReadPermission,
  pickSaveFileHandle,
} from "../app/file-system-access.ts";
import { clearLoadedSave, readSaveFile, showSave } from "../app/save-data.ts";
import { showToast } from "../app/toast.ts";
import { uploadSaveFile } from "./upload-save-file.ts";

const getReloadSaveButton = lazyHTMLElement("reload-save", HTMLButtonElement);

/** The poller of the watched file. It is only started once the file can be read. */
let watchedFile: FilePoller | undefined;

/**
 * "superseded" means that another file was opened, or the save cleared, while the file was being
 * read. The error is a message for the user.
 */
type ShowResult = "shown" | "superseded" | { readonly error: string };

/** Replaces the watched file, without starting to check it for changes. */
function setWatchedFile(poller: FilePoller | undefined) {
  watchedFile?.stop();
  watchedFile = poller;
  const reloadSaveButton = getReloadSaveButton();
  reloadSaveButton.classList.toggle("hidden", poller === undefined);
  reloadSaveButton.title =
    poller === undefined
      ? ""
      : `Reload ${poller.handle.name}. It also updates by itself when the game saves, while this page is open.`;
}

function createPoller(handle: FileSystemFileHandle): FilePoller {
  const poller = new FilePoller(handle, async (file) => {
    // An invalid save is ignored, since the game may still be writing the file.
    await showWatchedSave(poller, file, "Save file updated.");
  });
  return poller;
}

/** Returns undefined and shows a message if the file cannot be read. */
async function getFileOrWarn(
  handle: FileSystemFileHandle,
  message: string,
): Promise<File | undefined> {
  try {
    return await handle.getFile();
  } catch (error) {
    console.error("[save] Failed to read the save file:", error);
    showToast(message);
    return undefined;
  }
}

/** Shows the save in the watched file and keeps watching it, unless it was superseded. */
async function showWatchedSave(
  poller: FilePoller,
  file: File,
  message: string,
): Promise<ShowResult> {
  const { save, error } = await readSaveFile(file);
  if (watchedFile !== poller) {
    return "superseded";
  }
  if (save === undefined) {
    return { error };
  }

  showSave(save, message);
  poller.start(file);
  return "shown";
}

/**
 * Reads the save from a handle and watches it if it is a valid save. Otherwise, the previous file
 * is still watched, since its progress is still shown.
 */
async function loadFromHandle(handle: FileSystemFileHandle) {
  const file = await getFileOrWarn(
    handle,
    "The save file could not be read. Please upload it again.",
  );
  if (file === undefined) {
    return;
  }

  const loaded = await uploadSaveFile(file);
  if (!loaded) {
    return;
  }

  const poller = createPoller(handle);
  setWatchedFile(poller);
  poller.start(file);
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
  const poller = watchedFile;
  if (poller === undefined) {
    return;
  }

  if (!(await hasReadPermission(poller.handle, true))) {
    showToast("Permission to read the save file was not given.");
    return;
  }

  // Another file may have been opened while the browser was asking for permission.
  if (watchedFile !== poller) {
    return;
  }

  poller.start();

  const file = await getFileOrWarn(
    poller.handle,
    "The save file could not be read. Please try again.",
  );
  if (file === undefined) {
    return;
  }

  const result = await showWatchedSave(poller, file, "Save file reloaded.");
  if (typeof result === "object") {
    showToast(result.error);
  }
}

/** Stops watching the save file and forgets it, such as when another file is loaded. */
function forgetSaveFile() {
  setWatchedFile(undefined);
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
  clearLoadedSave();
}

export function initSaveFileWatcher(): void {
  getReloadSaveButton().addEventListener("click", () => {
    runInBackground(reloadSaveFile(), "[save] Failed to reload the save file");
  });

  // Background tabs only run timers about once a minute, so check as soon as the tab is shown.
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      watchedFile?.checkInBackground();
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

  if (handle === undefined || watchedFile !== undefined) {
    return;
  }

  const poller = createPoller(handle);
  setWatchedFile(poller);
  try {
    await loadStoredSave(poller);
  } catch (error) {
    console.warn("[save] Failed to load the stored save file:", error);
  }
}

/**
 * Loads the save of a previous visit if the browser still allows reading it (e.g. the user chose
 * "Allow on every visit"). Otherwise, the Reload button asks for permission when it is clicked.
 */
async function loadStoredSave(poller: FilePoller) {
  if (!(await hasReadPermission(poller.handle, false))) {
    return;
  }

  const file = await poller.handle.getFile();
  await showWatchedSave(poller, file, "Loaded your last save file.");
}
