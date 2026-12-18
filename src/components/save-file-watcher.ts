// Chromium browsers can keep a handle to the save file that was opened, so that it can be read
// again later. This is used to reload the save with one click (even after the page is reopened) and
// to update the progress automatically whenever the game writes the save.

import { getHTMLElementOfType } from "../elements.ts";
import { clearAllData, handleSaveFile } from "../save-data.ts";
import { runInBackground, showToast } from "../utils.ts";

/** How often the save file is checked for changes. */
const POLL_INTERVAL_MS = 2000;

const DATABASE_NAME = "silksong-tracker";
const STORE_NAME = "fileHandles";
const SAVE_FILE_KEY = "saveFile";

const reloadSaveButton = getHTMLElementOfType("reload-save", HTMLButtonElement);

interface OpenFilePickerOptions {
  readonly id: string;
  readonly types: ReadonlyArray<{
    readonly description: string;
    readonly accept: Readonly<Record<string, readonly string[]>>;
  }>;
}

type ShowOpenFilePicker = (
  options: OpenFilePickerOptions,
) => Promise<readonly FileSystemFileHandle[]>;

/** Methods of the File System Access API that are not in the TypeScript DOM types. */
interface FileHandlePermissions {
  readonly queryPermission: (descriptor: {
    mode: "read";
  }) => Promise<PermissionState>;
  readonly requestPermission: (descriptor: {
    mode: "read";
  }) => Promise<PermissionState>;
}

let watchedHandle: FileSystemFileHandle | undefined;
let lastModified: number | undefined;
let pollTimer: number | undefined;
let checking = false;

function getShowOpenFilePicker(): ShowOpenFilePicker | undefined {
  const showOpenFilePicker: unknown = Reflect.get(
    globalThis,
    "showOpenFilePicker",
  );
  return typeof showOpenFilePicker === "function"
    ? (showOpenFilePicker.bind(globalThis) as ShowOpenFilePicker)
    : undefined;
}

async function openDatabase(): Promise<IDBDatabase> {
  return await new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, 1);
    request.addEventListener("upgradeneeded", () => {
      request.result.createObjectStore(STORE_NAME);
    });
    request.addEventListener("success", () => {
      resolve(request.result);
    });
    request.addEventListener("error", () => {
      reject(request.error ?? new Error("Failed to open the database."));
    });
  });
}

async function runStoreRequest<T>(
  mode: IDBTransactionMode,
  createRequest: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const database = await openDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const store = database
        .transaction(STORE_NAME, mode)
        .objectStore(STORE_NAME);
      const request = createRequest(store);
      request.addEventListener("success", () => {
        resolve(request.result);
      });
      request.addEventListener("error", () => {
        reject(request.error ?? new Error("The database request failed."));
      });
    });
  } finally {
    database.close();
  }
}

async function getStoredHandle(): Promise<FileSystemFileHandle | undefined> {
  const stored = await runStoreRequest<unknown>("readonly", (store) =>
    store.get(SAVE_FILE_KEY),
  );
  return stored instanceof FileSystemFileHandle ? stored : undefined;
}

async function hasReadPermission(
  handle: FileSystemFileHandle,
  askUser: boolean,
): Promise<boolean> {
  if (!("queryPermission" in handle) || !("requestPermission" in handle)) {
    return true;
  }

  const permissions = handle as unknown as FileHandlePermissions;
  const descriptor = { mode: "read" } as const;
  if ((await permissions.queryPermission(descriptor)) === "granted") {
    return true;
  }
  if (!askUser) {
    return false;
  }

  return (await permissions.requestPermission(descriptor)) === "granted";
}

function setWatchedHandle(handle: FileSystemFileHandle | undefined) {
  watchedHandle = handle;
  lastModified = undefined;
  reloadSaveButton.classList.toggle("hidden", handle === undefined);
  reloadSaveButton.title =
    handle === undefined
      ? ""
      : `Reload ${handle.name}. It also updates by itself when the game saves, while this page is open.`;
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
  if (file.lastModified === lastModified) {
    return;
  }

  ({ lastModified } = file);
  await handleSaveFile(file, "update");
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

/** Reads the save from a handle and keeps watching it if it is a valid save. */
async function loadFromHandle(handle: FileSystemFileHandle) {
  let file: File;
  try {
    file = await handle.getFile();
  } catch (error) {
    console.error("[save] Failed to read the save file:", error);
    showToast("The save file could not be read. Please upload it again.");
    forgetSaveFile();
    return;
  }

  const loaded = await handleSaveFile(file);
  if (!loaded) {
    forgetSaveFile();
    return;
  }

  setWatchedHandle(handle);
  ({ lastModified } = file);
  startPolling();
  runInBackground(
    runStoreRequest("readwrite", (store) => store.put(handle, SAVE_FILE_KEY)),
    "[save] Failed to store the save file handle",
  );
}

async function reloadSaveFile() {
  const handle = watchedHandle;
  if (handle === undefined) {
    return;
  }

  if (!(await hasReadPermission(handle, true))) {
    showToast("Permission to read the save file was not given.");
    return;
  }

  await loadFromHandle(handle);
}

/** Stops watching the save file and forgets it, such as when another file is loaded. */
function forgetSaveFile() {
  stopPolling();
  setWatchedHandle(undefined);
  runInBackground(
    runStoreRequest("readwrite", (store) => store.delete(SAVE_FILE_KEY)),
    "[save] Failed to forget the save file handle",
  );
}

async function openPickedFile(showOpenFilePicker: ShowOpenFilePicker) {
  let handles: readonly FileSystemFileHandle[];
  try {
    handles = await showOpenFilePicker({
      id: "silksong-save",
      types: [
        {
          description: "Silksong save files",
          accept: {
            "application/json": [".json"],
            "application/octet-stream": [".dat"],
          },
        },
      ],
    });
  } catch (error) {
    // Closing the picker rejects with an "AbortError".
    if (!(error instanceof DOMException && error.name === "AbortError")) {
      console.error("[save] File picker error:", error);
    }
    return;
  }

  const [handle] = handles;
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

/**
 * Must be called synchronously in the "drop" event, since the data is not available afterwards.
 *
 * @returns Undefined if the browser does not support file handles.
 */
export function getDroppedFileHandle(
  dataTransfer: DataTransfer,
): Promise<FileSystemHandle | null> | undefined {
  type DataTransferItemWithHandle = DataTransferItem & {
    readonly getAsFileSystemHandle: () => Promise<FileSystemHandle | null>;
  };
  const item = dataTransfer.items[0];
  return item !== undefined && "getAsFileSystemHandle" in item
    ? (item as DataTransferItemWithHandle).getAsFileSystemHandle()
    : undefined;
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

/** Loads a file that the browser cannot keep a handle to, and stops watching the previous one. */
export async function loadUnwatchedFile(file: File | undefined): Promise<void> {
  forgetSaveFile();
  await handleSaveFile(file);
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
    handle = await getStoredHandle();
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

  // Another file may have been opened in the meantime.
  if (watchedHandle !== handle || !(await handleSaveFile(file, "restore"))) {
    return;
  }

  ({ lastModified } = file);
  startPolling();
}
