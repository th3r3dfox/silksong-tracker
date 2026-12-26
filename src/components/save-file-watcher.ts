// Loads the save files that the user chooses. Chromium browsers can also keep a handle to the save
// file that was opened, so that it can be read again later. This is used to reload the save with
// one click (even after the page is reopened) and to update the progress automatically whenever the
// game writes the save.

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
import { matchDLCFilterToSave } from "./dlc-dropdown.ts";
import { hideUploadOverlay, showUploadOverlay } from "./upload-overlay.ts";

const getReloadSaveButton = lazyHTMLElement("reload-save", HTMLButtonElement);
const getSavePermissionNotice = lazyHTMLElement(
  "save-permission-notice",
  HTMLButtonElement,
);

/** The poller of the watched file. It is only started once the file can be read. */
let watchedFile: FilePoller | undefined;

/** Increased by every load and every reset, so that a load that a newer one replaced is ignored. */
let loadGeneration = 0;

/** Returns false once another load or a reset has started. */
type IsCurrentLoad = () => boolean;

/**
 * "superseded" means that another file was opened, or the save cleared, while the file was being
 * read. The error is a message for the user.
 */
type LoadResult = "shown" | "superseded" | { readonly error: string };

function startLoad(): IsCurrentLoad {
  loadGeneration++;
  const generation = loadGeneration;
  return () => generation === loadGeneration;
}

/** Replaces the watched file, without starting to check it for changes. */
function setWatchedFile(poller: FilePoller | undefined) {
  watchedFile?.stop();
  watchedFile = poller;
  getReloadSaveButton().classList.toggle("hidden", poller === undefined);
  showPermissionState(true);
}

/**
 * Shows whether the browser allows reading the watched file. Browsers only ask for permission after
 * a click, so if it is missing, a notice tells the user to click on it.
 */
function showPermissionState(hasPermission: boolean) {
  const name = watchedFile?.handle.name;
  const notice = getSavePermissionNotice();
  notice.classList.toggle("hidden", name === undefined || hasPermission);
  notice.textContent = `Your browser needs permission to read ${name ?? "the save file"} again. Click here to resume tracking.`;

  const reloadSaveButton = getReloadSaveButton();
  if (name === undefined) {
    reloadSaveButton.title = "";
  } else if (hasPermission) {
    reloadSaveButton.title = `Reload ${name}. It also updates by itself when the game saves, while this page is open.`;
  } else {
    reloadSaveButton.title = `Give permission to read ${name} again.`;
  }
}

/** Replaces the watched file with this handle, without starting to check it for changes. */
function watchHandle(handle: FileSystemFileHandle): FilePoller {
  const poller = new FilePoller(handle, async (file) => {
    // An invalid save is ignored, since the game may still be writing the file.
    await showWatchedSave(poller, file, "Save file updated.");
  });
  setWatchedFile(poller);
  return poller;
}

/** Returns undefined and logs the error if the file cannot be read. */
async function getFile(
  handle: FileSystemFileHandle,
): Promise<File | undefined> {
  try {
    return await handle.getFile();
  } catch (error) {
    console.error("[save] Failed to read the save file:", error);
    return undefined;
  }
}

/**
 * Reads a save file and shows it, unless the load is no longer current once it has been read.
 * `isNewFile` is false when the watched file is read again.
 */
async function loadSaveFile(
  file: File,
  message: string,
  isNewFile: boolean,
  isCurrent: IsCurrentLoad,
): Promise<LoadResult> {
  const { save, error } = await readSaveFile(file);
  if (!isCurrent()) {
    return "superseded";
  }
  if (save === undefined) {
    return { error };
  }

  matchDLCFilterToSave(save, isNewFile);
  showSave(save, message);
  return "shown";
}

/** Shows the save in the watched file and keeps watching it, unless it was superseded. */
async function showWatchedSave(
  poller: FilePoller,
  file: File,
  message: string,
): Promise<LoadResult> {
  const result = await loadSaveFile(
    file,
    message,
    false,
    () => watchedFile === poller,
  );
  if (result === "shown") {
    poller.start(file);
  }
  return result;
}

/**
 * Loads a file that the user chose, and closes the upload window if it is a valid save. Otherwise,
 * the error is shown with the upload window.
 *
 * @returns Whether the save was shown.
 */
async function loadChosenFile(
  file: File | undefined,
  isCurrent: IsCurrentLoad,
): Promise<boolean> {
  const result =
    file === undefined
      ? { error: "No file selected." }
      : await loadSaveFile(
          file,
          "Save file loaded successfully!",
          true,
          isCurrent,
        );

  if (result === "superseded") {
    return false;
  }
  if (result !== "shown") {
    showToast(result.error);
    showUploadOverlay();
    return false;
  }

  hideUploadOverlay();
  return true;
}

/**
 * Reads the save from a handle and watches it if it is a valid save. Otherwise, the previous file
 * is still watched, since its progress is still shown.
 */
async function loadFromHandle(
  handle: FileSystemFileHandle,
  isCurrent: IsCurrentLoad,
) {
  const file = await getFile(handle);
  if (!isCurrent()) {
    return;
  }
  if (file === undefined) {
    showToast("The save file could not be read. Please upload it again.");
    return;
  }

  if (!(await loadChosenFile(file, isCurrent))) {
    return;
  }

  watchHandle(handle).start(file);
  runInBackground(
    storeSaveFileHandle(handle),
    "[save] Failed to store the save file handle",
  );
}

/**
 * Loads a file that the browser cannot keep a handle to, and stops watching the previous one if the
 * new one is a valid save.
 */
async function loadWithoutHandle(
  file: File | undefined,
  isCurrent: IsCurrentLoad,
) {
  if (await loadChosenFile(file, isCurrent)) {
    forgetSaveFile();
  }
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

  showPermissionState(true);
  poller.start();

  const file = await getFile(poller.handle);
  if (file === undefined) {
    showToast("The save file could not be read. Please try again.");
    return;
  }

  const result = await showWatchedSave(poller, file, "Save file reloaded.");
  if (typeof result === "object") {
    showToast(result.error);
  }
}

/** Stops watching the save file and forgets it, such as when another file is loaded. */
function forgetSaveFile() {
  loadGeneration++;
  setWatchedFile(undefined);
  runInBackground(
    deleteStoredSaveFileHandle(),
    "[save] Failed to forget the save file handle",
  );
}

async function openPickedFile(showOpenFilePicker: ShowOpenFilePicker) {
  const handle = await pickSaveFileHandle(showOpenFilePicker);
  if (handle !== undefined) {
    await loadFromHandle(handle, startLoad());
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
  const isCurrent = startLoad();
  const handle = await handlePromise;
  if (!isCurrent()) {
    return;
  }

  if (handle instanceof FileSystemFileHandle) {
    await loadFromHandle(handle, isCurrent);
  } else {
    await loadWithoutHandle(file, isCurrent);
  }
}

/** Loads a file from the file input, which the browser cannot keep a handle to. */
export async function loadUnwatchedFile(file: File | undefined): Promise<void> {
  await loadWithoutHandle(file, startLoad());
}

/** Forgets the save file and clears its progress. */
export function clearSaveFile(): void {
  forgetSaveFile();
  clearLoadedSave();
}

export function initSaveFileWatcher(): void {
  for (const button of [getReloadSaveButton(), getSavePermissionNotice()]) {
    button.addEventListener("click", () => {
      runInBackground(
        reloadSaveFile(),
        "[save] Failed to reload the save file",
      );
    });
  }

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
    restoreStoredHandle(startLoad()),
    "[save] Failed to restore the save file",
  );
}

/**
 * Shows the Reload button for the save file of a previous visit, and loads it if possible. Does
 * nothing if the user loaded another file or reset the save in the meantime.
 */
async function restoreStoredHandle(isCurrent: IsCurrentLoad) {
  let handle: FileSystemFileHandle | undefined;
  try {
    handle = await getStoredSaveFileHandle();
  } catch (error) {
    console.error("[save] Failed to get the stored save file:", error);
    return;
  }

  if (handle === undefined || !isCurrent()) {
    return;
  }

  const poller = watchHandle(handle);
  try {
    await loadStoredSave(poller);
  } catch (error) {
    console.warn("[save] Failed to load the stored save file:", error);
  }
}

/**
 * Loads the save of a previous visit if the browser still allows reading it (e.g. the user chose
 * "Allow on every visit"). Otherwise, a notice asks the user to give permission.
 */
async function loadStoredSave(poller: FilePoller) {
  if (!(await hasReadPermission(poller.handle, false))) {
    // Another file may have been opened while the permission was being checked.
    if (watchedFile === poller) {
      showPermissionState(false);
    }
    return;
  }

  const file = await getFile(poller.handle);
  if (file !== undefined) {
    await showWatchedSave(poller, file, "Loaded your last save file.");
  }
}
