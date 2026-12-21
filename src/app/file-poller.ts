import { runInBackground } from "./utils.ts";

export const POLL_INTERVAL_MS = 2000;

/** Checks a file for changes every few seconds, once started. */
export class FilePoller {
  private readonly onChange: (file: File) => Promise<void>;
  private lastModified: number | undefined;
  private timer: number | undefined;
  private checking = false;

  readonly handle: FileSystemFileHandle;

  constructor(
    handle: FileSystemFileHandle,
    onChange: (file: File) => Promise<void>,
  ) {
    this.handle = handle;
    this.onChange = onChange;
  }

  private async check() {
    if (this.timer === undefined || this.checking) {
      return;
    }

    this.checking = true;
    try {
      await this.readIfChanged();
    } finally {
      this.checking = false;
    }
  }

  private async readIfChanged() {
    let file: File;
    try {
      file = await this.handle.getFile();
    } catch (error) {
      // The game may be replacing the file, so it is checked again on the next tick.
      console.warn("[save] Failed to read the watched save file:", error);
      return;
    }

    // The poller may have been stopped while the file was being read.
    if (this.timer === undefined || file.lastModified === this.lastModified) {
      return;
    }

    // Set before the file is handled, so that an invalid one is not read again until it changes.
    this.lastModified = file.lastModified;
    await this.onChange(file);
  }

  /** `file` is the version of the file that was just read, if any, which is not a change. */
  start(file?: File): void {
    if (file !== undefined) {
      this.lastModified = file.lastModified;
    }

    this.stop();
    this.timer = globalThis.setInterval(() => {
      this.checkInBackground();
    }, POLL_INTERVAL_MS);
  }

  stop(): void {
    globalThis.clearInterval(this.timer);
    this.timer = undefined;
  }

  /** Checks the file now instead of on the next tick. Does nothing if it was not started. */
  checkInBackground(): void {
    runInBackground(
      this.check(),
      "[save] Failed to check the save file for changes",
    );
  }
}
