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
  matchDLCFilterToSave: vi.fn<(save: unknown, isNewFile: boolean) => void>(),
  notice: {
    addEventListener: vi.fn<(type: string, listener: () => void) => void>(),
    classList: {
      toggle: vi.fn(),
    },
    textContent: "",
  },
  readSaveFile:
    vi.fn<(file: unknown) => Promise<{ save?: unknown; error?: string }>>(),
  showSave: vi.fn<(save: unknown, message: string) => void>(),
  showToast: vi.fn(),
  showUploadOverlay: vi.fn(),
  storeSaveFileHandle: vi.fn<(handle: unknown) => Promise<void>>(),
}));

vi.mock("../app/elements.ts", () => ({
  lazyHTMLElement: (id: string) => () =>
    id === "save-permission-notice" ? mocks.notice : mocks.button,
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
vi.mock("./dlc-dropdown.ts", () => ({
  matchDLCFilterToSave: mocks.matchDLCFilterToSave,
}));
vi.mock("./upload-overlay.ts", () => ({
  hideUploadOverlay: vi.fn(),
  showUploadOverlay: mocks.showUploadOverlay,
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

async function dropHandle(
  watcher: Awaited<ReturnType<typeof openPage>>,
  handle: FakeHandle,
) {
  await watcher.loadDroppedFile(
    undefined,
    Promise.resolve(handle as unknown as FileSystemHandle),
  );
}

/** Opens the page and drops a file on it, which is then watched. The calls so far are forgotten. */
async function openPageWithFile() {
  const handle = new FakeHandle();
  const watcher = await openPage();
  await dropHandle(watcher, handle);
  vi.clearAllMocks();
  return {
    handle,
    watcher,
  };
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

async function click(button: Pick<typeof mocks.button, "addEventListener">) {
  const call = button.addEventListener.mock.calls.find(
    ([type]) => type === "click",
  );
  call?.[1]();
  await vi.advanceTimersByTimeAsync(0);
}

async function clickReload() {
  await click(mocks.button);
}

async function clickNotice() {
  await click(mocks.notice);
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
  mocks.hasReadPermission.mockResolvedValue(true);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("watching", () => {
  test("loads the file again only when it changed", async () => {
    const { handle } = await openPageWithFile();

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
    const { handle } = await openPageWithFile();

    handle.lastModified = 2;
    handle.getFile.mockRejectedValueOnce(new Error("The file is in use."));
    await waitForPoll();
    expect(mocks.showSave).not.toHaveBeenCalled();

    await waitForPoll();
    expect(mocks.showSave).toHaveBeenCalledOnce();
  });

  test("stops when the save is cleared", async () => {
    const { handle, watcher } = await openPageWithFile();
    watcher.clearSaveFile();

    handle.lastModified = 2;
    await waitForPoll();
    expect(mocks.showSave).not.toHaveBeenCalled();
    expect(mocks.deleteStoredSaveFileHandle).toHaveBeenCalledOnce();
    expect(mocks.clearLoadedSave).toHaveBeenCalledOnce();
  });

  test("ignores a read that finishes after the save is cleared", async () => {
    const { handle, watcher } = await openPageWithFile();
    const finishRead = delayNextRead(handle);
    await waitForPoll();

    watcher.clearSaveFile();
    await finishRead();
    expect(mocks.showSave).not.toHaveBeenCalled();
  });

  test("ignores a read that finishes after another file is opened", async () => {
    const { handle, watcher } = await openPageWithFile();
    const finishRead = delayNextRead(handle);
    await waitForPoll();

    await dropHandle(watcher, new FakeHandle());
    await finishRead();
    expect(mocks.showSave).toHaveBeenCalledExactlyOnceWith(
      { lastModified: 1 },
      "Save file loaded successfully!",
    );
  });

  test("ignores a save that is decoded after the save is cleared", async () => {
    const { handle, watcher } = await openPageWithFile();
    const finishDecode = delayNextDecode();
    handle.lastModified = 2;
    await waitForPoll();
    expect(mocks.readSaveFile).toHaveBeenCalledOnce();

    watcher.clearSaveFile();
    await finishDecode();
    expect(mocks.showSave).not.toHaveBeenCalled();
  });

  test("keeps the progress when the changed file is not a valid save", async () => {
    const { handle } = await openPageWithFile();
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
    mocks.readSaveFile.mockResolvedValueOnce({ error: "Invalid" });
    const { handle } = await openPageWithFile();

    handle.lastModified = 2;
    await waitForPoll();
    expect(mocks.showSave).not.toHaveBeenCalled();
    expect(mocks.storeSaveFileHandle).not.toHaveBeenCalled();
  });

  test("continues when another file that is opened cannot be loaded", async () => {
    const { handle, watcher } = await openPageWithFile();
    const unreadable = new FakeHandle();
    unreadable.getFile.mockRejectedValue(new Error("The file is gone."));
    await dropHandle(watcher, unreadable);

    mocks.readSaveFile.mockResolvedValueOnce({ error: "Invalid" });
    await dropHandle(watcher, new FakeHandle());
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
    const { handle, watcher } = await openPageWithFile();
    await watcher.loadUnwatchedFile({ lastModified: 1 } as unknown as File);
    expect(mocks.deleteStoredSaveFileHandle).toHaveBeenCalledOnce();
    expect(mocks.showSave).toHaveBeenCalledOnce();

    handle.lastModified = 2;
    await waitForPoll();
    expect(mocks.showSave).toHaveBeenCalledOnce();
  });
});

describe("a file that the user opens", () => {
  test("is ignored when it is decoded after a newer file is opened", async () => {
    const watcher = await openPage();
    const slowHandle = new FakeHandle();
    const fastHandle = new FakeHandle();
    fastHandle.lastModified = 5;
    const finishDecode = delayNextDecode();
    const slowLoad = dropHandle(watcher, slowHandle);
    await vi.advanceTimersByTimeAsync(0);
    expect(mocks.readSaveFile).toHaveBeenCalledOnce();

    await dropHandle(watcher, fastHandle);
    await finishDecode();
    await slowLoad;
    expect(mocks.showSave).toHaveBeenCalledExactlyOnceWith(
      { lastModified: 5 },
      "Save file loaded successfully!",
    );
    expect(mocks.storeSaveFileHandle).toHaveBeenCalledExactlyOnceWith(
      fastHandle,
    );

    slowHandle.lastModified = 2;
    fastHandle.lastModified = 6;
    await waitForPoll();
    expect(mocks.showSave).toHaveBeenCalledTimes(2);
    expect(mocks.showSave).toHaveBeenLastCalledWith(
      { lastModified: 6 },
      "Save file updated.",
    );
  });

  test("is ignored when the save is reset while it is decoded", async () => {
    const watcher = await openPage();
    const handle = new FakeHandle();
    const finishDecode = delayNextDecode();
    const load = dropHandle(watcher, handle);
    await vi.advanceTimersByTimeAsync(0);

    watcher.clearSaveFile();
    await finishDecode();
    await load;
    expect(mocks.showSave).not.toHaveBeenCalled();
    expect(mocks.storeSaveFileHandle).not.toHaveBeenCalled();

    handle.lastModified = 2;
    await waitForPoll();
    expect(mocks.showSave).not.toHaveBeenCalled();
  });

  test("without a handle is ignored when the save is reset while it is decoded", async () => {
    const watcher = await openPage();
    const finishDecode = delayNextDecode();
    const load = watcher.loadUnwatchedFile({
      lastModified: 1,
    } as unknown as File);
    await vi.advanceTimersByTimeAsync(0);

    watcher.clearSaveFile();
    await finishDecode();
    await load;
    expect(mocks.showSave).not.toHaveBeenCalled();
    expect(mocks.deleteStoredSaveFileHandle).toHaveBeenCalledOnce();
  });

  test("shows the upload window again when it is not a valid save", async () => {
    const watcher = await openPage();
    mocks.readSaveFile.mockResolvedValueOnce({ error: "Invalid" });
    await watcher.loadUnwatchedFile({ lastModified: 1 } as unknown as File);
    expect(mocks.showToast).toHaveBeenCalledExactlyOnceWith("Invalid");
    expect(mocks.showUploadOverlay).toHaveBeenCalledOnce();
  });
});

describe("Reload button", () => {
  test("keeps watching when the reload fails", async () => {
    const { handle, watcher } = await openPageWithFile();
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
    const { handle, watcher } = await openPageWithFile();
    watcher.initSaveFileWatcher();
    const finishRead = delayNextRead(handle);
    await clickReload();

    watcher.clearSaveFile();
    await finishRead();
    expect(mocks.showSave).not.toHaveBeenCalled();
  });

  test("ignores a save that is decoded after the save is cleared", async () => {
    const { watcher } = await openPageWithFile();
    watcher.initSaveFileWatcher();
    const finishDecode = delayNextDecode();
    await clickReload();
    expect(mocks.readSaveFile).toHaveBeenCalledOnce();

    watcher.clearSaveFile();
    await finishDecode();
    expect(mocks.showSave).not.toHaveBeenCalled();
  });

  test("shows a message when the file is not a valid save", async () => {
    const { watcher } = await openPageWithFile();
    watcher.initSaveFileWatcher();
    mocks.readSaveFile.mockResolvedValueOnce({ error: "Invalid" });
    await clickReload();
    expect(mocks.showSave).not.toHaveBeenCalled();
    expect(mocks.showToast).toHaveBeenCalledExactlyOnceWith("Invalid");
  });

  test("does not read the file without permission", async () => {
    const { watcher } = await openPageWithFile();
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

  test("is not loaded when the user opens another file first", async () => {
    mocks.getStoredSaveFileHandle.mockResolvedValue(new FakeHandle());
    const watcher = await openPage();
    watcher.initSaveFileWatcher();
    const finishDecode = delayNextDecode();
    const load = watcher.loadUnwatchedFile({
      lastModified: 5,
    } as unknown as File);
    await vi.advanceTimersByTimeAsync(0);
    expect(mocks.showSave).not.toHaveBeenCalled();

    await finishDecode();
    await load;
    expect(mocks.showSave).toHaveBeenCalledExactlyOnceWith(
      {},
      "Save file loaded successfully!",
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

  test("shows a notice without permission until it is given", async () => {
    mocks.getStoredSaveFileHandle.mockResolvedValue(new FakeHandle());
    mocks.hasReadPermission.mockResolvedValue(false);
    const watcher = await openPage();
    watcher.initSaveFileWatcher();
    await vi.advanceTimersByTimeAsync(0);
    expect(mocks.notice.classList.toggle).toHaveBeenLastCalledWith(
      "hidden",
      false,
    );
    expect(mocks.notice.textContent).toContain("user1.dat");

    await clickNotice();
    expect(mocks.notice.classList.toggle).toHaveBeenLastCalledWith(
      "hidden",
      false,
    );

    mocks.hasReadPermission.mockResolvedValue(true);
    await clickNotice();
    expect(mocks.notice.classList.toggle).toHaveBeenLastCalledWith(
      "hidden",
      true,
    );
    expect(mocks.showSave).toHaveBeenCalledOnce();
  });

  test("does not show the notice when another file is opened first", async () => {
    mocks.getStoredSaveFileHandle.mockResolvedValue(new FakeHandle());
    const { promise, resolve } = Promise.withResolvers<boolean>();
    mocks.hasReadPermission.mockReturnValueOnce(promise);
    const watcher = await openPage();
    watcher.initSaveFileWatcher();
    await vi.advanceTimersByTimeAsync(0);

    await dropHandle(watcher, new FakeHandle());
    resolve(false);
    await vi.advanceTimersByTimeAsync(0);
    expect(mocks.notice.classList.toggle).not.toHaveBeenCalledWith(
      "hidden",
      false,
    );
  });
});
