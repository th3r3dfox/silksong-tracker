// Keeps the handle of the save file in IndexedDB, since `localStorage` cannot store it.

const DATABASE_NAME = "silksong-tracker";
const STORE_NAME = "fileHandles";
const SAVE_FILE_KEY = "saveFile";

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

export async function getStoredSaveFileHandle(): Promise<
  FileSystemFileHandle | undefined
> {
  const stored = await runStoreRequest<unknown>("readonly", (store) =>
    store.get(SAVE_FILE_KEY),
  );
  return stored instanceof FileSystemFileHandle ? stored : undefined;
}

export async function storeSaveFileHandle(
  handle: FileSystemFileHandle,
): Promise<void> {
  await runStoreRequest("readwrite", (store) =>
    store.put(handle, SAVE_FILE_KEY),
  );
}

export async function deleteStoredSaveFileHandle(): Promise<void> {
  await runStoreRequest("readwrite", (store) => store.delete(SAVE_FILE_KEY));
}
