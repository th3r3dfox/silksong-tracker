import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { POLL_INTERVAL_MS } from "../app/file-poller.ts";

const mocks = vi.hoisted(() => ({
  button: {
    addEventListener: vi.fn<(type: string, listener: () => void) => void>(),
    classList: {
      toggle: vi.fn(),
    },
    title: "",
  },
  clearLoadedSave: vi.fn(),
  deleteStoredSaveFileHandle: vi.fn<() => Promise<void>>(),
  getStoredSaveFileHandle: vi.fn<() => Promise<unknown>>(),
  hasReadPermission: vi.fn<() => Promise<boolean>>(),
  readSaveFile:
    vi.fn<(file: unknown) => Promise<{ save?: unknown; error?: string }>>(),
  showSave: vi.fn<(save: unknown, message: string) => void>(),
  showToast: vi.fn(),
  storeSaveFileHandle: vi.fn<() => Promise<void>>(),
  uploadSaveFile: vi.fn<(file: unknown) => Promise<boolean>>(),
}));

vi.mock("../app/elements.ts", () => ({
  lazyHTMLElement: () => () => mocks.button,
}));
vi.mock("../app/file-handle-store.ts", () => ({
  deleteStoredSaveFileHandle: mocks.deleteStoredSaveFileHandle,
  getStoredSaveFileHandle: mocks.getStoredSaveFileHandle,
  storeSaveFileHandle: mocks.storeSaveFileHandle,
}));
vi.mock("../app/file-system-access.ts", () => ({
  getShowOpenFilePicker: () => vi.fn(),
  hasReadPermission: mocks.hasReadPermission,
  pickSaveFileHandle: vi.fn(),
}));
vi.mock("../app/save-data.ts", () => ({
  clearLoadedSave: mocks.clearLoadedSave,
  readSaveFile: mocks.readSaveFile,
  showSave: mocks.showSave,
}));
vi.mock("../app/async.ts", () => ({
  runInBackground: async (promise: Promise<unknown>) => await promise,
}));
vi.mock("../app/toast.ts", () => ({
  showToast: mocks.showToast,
}));
vi.mock("./upload-save-file.ts", () => ({
  uploadSaveFile: mocks.uploadSaveFile,
}));

class FakeHandle {
  readonly name = "user1.dat";
  lastModified = 1;
  readonly getFile = vi.fn<() => Promise<{ lastModified: number }>>();

  constructor() {
    this.getFile.mockImplementation(async () => {
      await Promise.resolve();
      return { lastModified: this.lastModified };
    });
  }
}

async function openPage() {
  vi.resetModules();
  return await import("./save-file-watcher.ts");
}

/** Opens the page and drops a file on it, which is then watched. */
async function openPageWithFile(handle: FakeHandle) {
  const watcher = await openPage();
  await watcher.loadDroppedFile(
    undefined,
    Promise.resolve(handle as unknown as FileSystemHandle),
  );
  return watcher;
}

/** Makes the next read of the file wait until the returned function is called. */
function delayNextRead(handle: FakeHandle) {
  const { promise, resolve } = Promise.withResolvers<{
    lastModified: number;
  }>();
  handle.getFile.mockReturnValueOnce(promise);
  return async () => {
    resolve({ lastModified: 2 });
    await vi.advanceTimersByTimeAsync(0);
  };
}

/** Makes the next decoding of a save wait until the returned function is called. */
function delayNextDecode() {
  const { promise, resolve } = Promise.withResolvers<{ save: unknown }>();
  mocks.readSaveFile.mockReturnValueOnce(promise);
  return async () => {
    resolve({
      save: {},
    });
    await vi.advanceTimersByTimeAsync(0);
  };
}

async function waitForPoll() {
  await vi.advanceTimersByTimeAsync(POLL_INTERVAL_MS);
}

async function clickReload() {
  const call = mocks.button.addEventListener.mock.calls.find(
    ([type]) => type === "click",
  );
  call?.[1]();
  await vi.advanceTimersByTimeAsync(0);
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers();
  vi.stubGlobal("FileSystemFileHandle", FakeHandle);
  vi.stubGlobal("HTMLButtonElement", EventTarget);
  vi.stubGlobal("document", { addEventListener: vi.fn() });
  vi.spyOn(console, "error").mockReturnValue();
  vi.spyOn(console, "warn").mockReturnValue();
  mocks.getStoredSaveFileHandle.mockResolvedValue(undefined);
  mocks.readSaveFile.mockImplementation(async (file) => {
    await Promise.resolve();
    return { save: file };
  });
  mocks.uploadSaveFile.mockResolvedValue(true);
  mocks.hasReadPermission.mockResolvedValue(true);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("watching", () => {
  test("loads the file again only when it changed", async () => {
    const handle = new FakeHandle();
    await openPageWithFile(handle);

    await waitForPoll();
    expect(mocks.showSave).not.toHaveBeenCalled();

    handle.lastModified = 2;
    await waitForPoll();
    await waitForPoll();
    expect(mocks.showSave).toHaveBeenCalledExactlyOnceWith(
      { lastModified: 2 },
      "Save file updated.",
    );
  });

  test("continues after the file could not be read", async () => {
    const handle = new FakeHandle();
    await openPageWithFile(handle);

    handle.lastModified = 2;
    handle.getFile.mockRejectedValueOnce(new Error("The file is in use."));
    await waitForPoll();
    expect(mocks.showSave).not.toHaveBeenCalled();

    await waitForPoll();
    expect(mocks.showSave).toHaveBeenCalledOnce();
  });

  test("stops when the save is cleared", async () => {
    const handle = new FakeHandle();
    const watcher = await openPageWithFile(handle);
    watcher.clearSaveFile();

    handle.lastModified = 2;
    await waitForPoll();
    expect(mocks.showSave).not.toHaveBeenCalled();
    expect(mocks.deleteStoredSaveFileHandle).toHaveBeenCalledOnce();
    expect(mocks.clearLoadedSave).toHaveBeenCalledOnce();
  });

  test("ignores a read that finishes after the save is cleared", async () => {
    const handle = new FakeHandle();
    const watcher = await openPageWithFile(handle);
    const finishRead = delayNextRead(handle);
    await waitForPoll();

    watcher.clearSaveFile();
    await finishRead();
    expect(mocks.showSave).not.toHaveBeenCalled();
  });

  test("ignores a read that finishes after another file is opened", async () => {
    const handle = new FakeHandle();
    const watcher = await openPageWithFile(handle);
    const finishRead = delayNextRead(handle);
    await waitForPoll();

    await watcher.loadDroppedFile(
      undefined,
      Promise.resolve(new FakeHandle() as unknown as FileSystemHandle),
    );
    await finishRead();
    expect(mocks.showSave).not.toHaveBeenCalled();
  });

  test("ignores a save that is decoded after the save is cleared", async () => {
    const handle = new FakeHandle();
    const watcher = await openPageWithFile(handle);
    const finishDecode = delayNextDecode();
    handle.lastModified = 2;
    await waitForPoll();
    expect(mocks.readSaveFile).toHaveBeenCalledOnce();

    watcher.clearSaveFile();
    await finishDecode();
    expect(mocks.showSave).not.toHaveBeenCalled();
  });

  test("keeps the progress when the changed file is not a valid save", async () => {
    const handle = new FakeHandle();
    await openPageWithFile(handle);
    mocks.readSaveFile.mockResolvedValueOnce({ error: "Invalid" });
    handle.lastModified = 2;
    await waitForPoll();
    expect(mocks.showSave).not.toHaveBeenCalled();
    expect(mocks.showToast).not.toHaveBeenCalled();

    handle.lastModified = 3;
    await waitForPoll();
    expect(mocks.showSave).toHaveBeenCalledOnce();
  });

  test("does not start for a file that is not a valid save", async () => {
    mocks.uploadSaveFile.mockResolvedValue(false);
    const handle = new FakeHandle();
    await openPageWithFile(handle);

    handle.lastModified = 2;
    await waitForPoll();
    expect(mocks.showSave).not.toHaveBeenCalled();
    expect(mocks.storeSaveFileHandle).not.toHaveBeenCalled();
  });

  test("continues when another file that is opened cannot be loaded", async () => {
    const handle = new FakeHandle();
    const watcher = await openPageWithFile(handle);
    const unreadable = new FakeHandle();
    unreadable.getFile.mockRejectedValue(new Error("The file is gone."));
    await watcher.loadDroppedFile(
      undefined,
      Promise.resolve(unreadable as unknown as FileSystemHandle),
    );

    mocks.uploadSaveFile.mockResolvedValue(false);
    await watcher.loadDroppedFile(
      undefined,
      Promise.resolve(new FakeHandle() as unknown as FileSystemHandle),
    );
    await watcher.loadUnwatchedFile(undefined);
    expect(mocks.deleteStoredSaveFileHandle).not.toHaveBeenCalled();

    handle.lastModified = 2;
    await waitForPoll();
    expect(mocks.showSave).toHaveBeenCalledExactlyOnceWith(
      { lastModified: 2 },
      "Save file updated.",
    );
  });

  test("stops when a file without a handle is loaded", async () => {
    const handle = new FakeHandle();
    const watcher = await openPageWithFile(handle);
    await watcher.loadUnwatchedFile(undefined);
    expect(mocks.deleteStoredSaveFileHandle).toHaveBeenCalledOnce();

    handle.lastModified = 2;
    await waitForPoll();
    expect(mocks.showSave).not.toHaveBeenCalled();
  });
});

describe("Reload button", () => {
  test("keeps watching when the reload fails", async () => {
    const handle = new FakeHandle();
    const watcher = await openPageWithFile(handle);
    watcher.initSaveFileWatcher();

    handle.getFile.mockRejectedValueOnce(new Error("The file is in use."));
    await clickReload();
    expect(mocks.showSave).not.toHaveBeenCalled();
    expect(mocks.showToast).toHaveBeenCalledOnce();

    handle.lastModified = 2;
    await waitForPoll();
    expect(mocks.showSave).toHaveBeenCalledOnce();
  });

  test("ignores a read that finishes after the save is cleared", async () => {
    const handle = new FakeHandle();
    const watcher = await openPageWithFile(handle);
    watcher.initSaveFileWatcher();
    const finishRead = delayNextRead(handle);
    await clickReload();

    watcher.clearSaveFile();
    await finishRead();
    expect(mocks.showSave).not.toHaveBeenCalled();
  });

  test("ignores a save that is decoded after the save is cleared", async () => {
    const handle = new FakeHandle();
    const watcher = await openPageWithFile(handle);
    watcher.initSaveFileWatcher();
    const finishDecode = delayNextDecode();
    await clickReload();
    expect(mocks.readSaveFile).toHaveBeenCalledOnce();

    watcher.clearSaveFile();
    await finishDecode();
    expect(mocks.showSave).not.toHaveBeenCalled();
  });

  test("shows a message when the file is not a valid save", async () => {
    const handle = new FakeHandle();
    const watcher = await openPageWithFile(handle);
    watcher.initSaveFileWatcher();
    mocks.readSaveFile.mockResolvedValueOnce({ error: "Invalid" });
    await clickReload();
    expect(mocks.showSave).not.toHaveBeenCalled();
    expect(mocks.showToast).toHaveBeenCalledExactlyOnceWith("Invalid");
  });

  test("does not read the file without permission", async () => {
    const handle = new FakeHandle();
    const watcher = await openPageWithFile(handle);
    watcher.initSaveFileWatcher();

    mocks.hasReadPermission.mockResolvedValue(false);
    await clickReload();
    expect(mocks.showSave).not.toHaveBeenCalled();
  });
});

describe("the file of a previous visit", () => {
  test("is loaded and watched when the browser still allows it", async () => {
    const handle = new FakeHandle();
    mocks.getStoredSaveFileHandle.mockResolvedValue(handle);
    const watcher = await openPage();
    watcher.initSaveFileWatcher();
    await vi.advanceTimersByTimeAsync(0);
    expect(mocks.showSave).toHaveBeenLastCalledWith(
      { lastModified: 1 },
      "Loaded your last save file.",
    );

    handle.lastModified = 2;
    await waitForPoll();
    expect(mocks.showSave).toHaveBeenLastCalledWith(
      { lastModified: 2 },
      "Save file updated.",
    );
  });

  test("waits for the Reload button without permission", async () => {
    mocks.getStoredSaveFileHandle.mockResolvedValue(new FakeHandle());
    mocks.hasReadPermission.mockResolvedValue(false);
    const watcher = await openPage();
    watcher.initSaveFileWatcher();
    await vi.advanceTimersByTimeAsync(0);
    expect(mocks.showSave).not.toHaveBeenCalled();

    mocks.hasReadPermission.mockResolvedValue(true);
    await clickReload();
    expect(mocks.showSave).toHaveBeenCalledExactlyOnceWith(
      { lastModified: 1 },
      "Save file reloaded.",
    );
  });
});
