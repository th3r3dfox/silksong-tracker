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
    let blocked = false;
    request.addEventListener("success", () => {
      // The database opens once the other tab closes it, after this request has already failed.
      if (blocked) {
        request.result.close();
        return;
      }
      resolve(request.result);
    });
    request.addEventListener("error", () => {
      reject(request.error ?? new Error("Failed to open the database."));
    });
    request.addEventListener("blocked", () => {
      blocked = true;
      reject(new Error("The database is blocked by another tab."));
    });
  });
}

async function runStoreRequest<T>(
  mode: IDBTransactionMode,
  createRequest: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const database = await openDatabase();
  try {
    // A write is only saved once its transaction completes, which can still fail after the request
    // succeeded.
    return await new Promise((resolve, reject) => {
      const transaction = database.transaction(STORE_NAME, mode);
      const request = createRequest(transaction.objectStore(STORE_NAME));
      transaction.addEventListener("complete", () => {
        resolve(request.result);
      });
      transaction.addEventListener("abort", () => {
        reject(
          transaction.error ?? new Error("The database transaction failed."),
        );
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
