import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import {
  analyzeSaveData,
  getObtainedItemKeys,
} from "../analysis/analyze-save.ts";
import { createSyntheticSave } from "../analysis/test-fixtures.ts";
import type { LoadedSave } from "./save-store.ts";
import { STORAGE_KEYS } from "./storage.ts";

const STORAGE_KEY = STORAGE_KEYS.manualMarks;
const DASH = "flag:ability-swift-step";

const storage = new Map<string, string>();

/** Imports fresh modules, like opening the page again. */
async function openPage(loadedSave?: LoadedSave) {
  vi.resetModules();
  const marks = await import("./manual-marks.ts");
  const { setLoadedSave } = await import("./save-store.ts");
  const { getActiveAnalysis } = await import("./active-analysis.ts");
  setLoadedSave(loadedSave);
  return {
    ...marks,
    getActiveAnalysis,
  };
}

function getStoredKeys(): unknown {
  return JSON.parse(storage.get(STORAGE_KEY) ?? "");
}

beforeEach(() => {
  storage.clear();
  vi.stubGlobal("localStorage", {
    // The real one returns null too.
    // eslint-disable-next-line unicorn/no-null
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => {
      storage.set(key, value);
    },
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("toggleManualItem", () => {
  test("keeps a mark after the page is opened again", async () => {
    const marks = await openPage();
    marks.toggleManualItem(DASH);

    const reopened = await openPage();
    reopened.setManualMode(true);
    expect(reopened.getActiveAnalysis()?.items[DASH]?.status).toBe("done");
  });

  test("updates the analysis that was already built", async () => {
    const marks = await openPage();
    marks.setManualMode(true);
    const before = marks.getActiveAnalysis();

    marks.toggleManualItem(DASH);
    const marked = marks.getActiveAnalysis();
    expect(marked).not.toBe(before);
    expect(marked?.items[DASH]?.status).toBe("done");

    marks.toggleManualItem(DASH);
    expect(marks.getActiveAnalysis()?.items[DASH]?.status).toBe("missing");
    expect(getStoredKeys()).toStrictEqual([]);
  });

  test("updates the analysis when the marks cannot be stored", async () => {
    vi.spyOn(console, "warn").mockReturnValue();
    vi.spyOn(localStorage, "setItem").mockImplementation(() => {
      throw new DOMException("The quota has been exceeded.");
    });
    const marks = await openPage();
    marks.setManualMode(true);
    marks.getActiveAnalysis();

    marks.toggleManualItem(DASH);
    expect(marks.getActiveAnalysis()?.items[DASH]?.status).toBe("done");
  });
});

describe("stored marks", () => {
  test("are migrated from old keys", async () => {
    storage.set(STORAGE_KEY, JSON.stringify([`${DASH}:Swift Step`, 5]));
    const marks = await openPage();
    marks.setManualMode(true);
    expect(marks.getActiveAnalysis()?.items[DASH]?.status).toBe("done");
  });

  test("are ignored when they are not valid", async () => {
    storage.set(STORAGE_KEY, "{not json");
    const marks = await openPage();
    expect(marks.hasManualMarks()).toBe(false);
  });

  test("are ignored when they cannot be read", async () => {
    vi.spyOn(console, "warn").mockReturnValue();
    vi.spyOn(localStorage, "getItem").mockImplementation(() => {
      throw new DOMException("Access is denied.", "SecurityError");
    });
    const marks = await openPage();
    expect(marks.hasManualMarks()).toBe(false);
  });

  test("are removed when cleared", async () => {
    const marks = await openPage();
    marks.toggleManualItem(DASH);
    marks.clearManualItems();
    expect(marks.hasManualMarks()).toBe(false);
    expect(getStoredKeys()).toStrictEqual([]);
  });
});

describe("copySaveProgressToMarks", () => {
  const loadedSave = {
    rawSave: {},
    ...analyzeSaveData(createSyntheticSave(1)),
  } as const satisfies LoadedSave;

  test("marks every item obtained in the save", async () => {
    const marks = await openPage(loadedSave);
    expect(marks.copySaveProgressToMarks()).toBe(true);

    marks.setManualMode(true);
    const analysis = marks.getActiveAnalysis();
    expect(analysis).toBeDefined();
    expect(analysis && getObtainedItemKeys(analysis)).toStrictEqual(
      getObtainedItemKeys(loadedSave.analysis),
    );
  });

  test("does not change existing marks", async () => {
    const marks = await openPage(loadedSave);
    marks.toggleManualItem(DASH);
    expect(marks.copySaveProgressToMarks()).toBe(false);
    expect(getStoredKeys()).toStrictEqual([DASH]);
  });

  test("does nothing without a save", async () => {
    const marks = await openPage();
    expect(marks.copySaveProgressToMarks()).toBe(false);
  });
});
