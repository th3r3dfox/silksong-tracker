// Wrappers for the parts of the File System Access API (Chromium browsers only) that are not in the
// TypeScript DOM types.

interface OpenFilePickerOptions {
  readonly id: string;
  readonly types: ReadonlyArray<{
    readonly description: string;
    readonly accept: Readonly<Record<string, readonly string[]>>;
  }>;
}

export type ShowOpenFilePicker = (
  options: OpenFilePickerOptions,
) => Promise<readonly FileSystemFileHandle[]>;

interface FileHandlePermissions {
  readonly queryPermission: (descriptor: {
    mode: "read";
  }) => Promise<PermissionState>;
  readonly requestPermission: (descriptor: {
    mode: "read";
  }) => Promise<PermissionState>;
}

/** Returns undefined if the browser does not support the File System Access API. */
export function getShowOpenFilePicker(): ShowOpenFilePicker | undefined {
  const showOpenFilePicker: unknown = Reflect.get(
    globalThis,
    "showOpenFilePicker",
  );
  return typeof showOpenFilePicker === "function"
    ? (showOpenFilePicker.bind(globalThis) as ShowOpenFilePicker)
    : undefined;
}

/** Returns undefined if the user closed the picker without choosing a file. */
export async function pickSaveFileHandle(
  showOpenFilePicker: ShowOpenFilePicker,
): Promise<FileSystemFileHandle | undefined> {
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
    if (error instanceof DOMException && error.name === "AbortError") {
      return undefined;
    }
    throw error;
  }

  return handles[0];
}

export async function hasReadPermission(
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
