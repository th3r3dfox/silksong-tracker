import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { LoadedSave } from "../app/save-store.ts";
import { STORAGE_KEYS } from "../app/storage.ts";

const storage = new Map<string, string>();

class FakeCheckbox {
  type = "";
  checked = false;
  onChange: (() => void) | undefined;

  addEventListener(_type: string, listener: () => void) {
    this.onChange = listener;
  }
}

const mocks = vi.hoisted(() => ({
  createElement: vi.fn<(tag: string) => unknown>(),
  updateAreaFilterOptions: vi.fn<(dlcs: readonly string[]) => void>(),
}));

vi.mock("../app/elements.ts", () => ({
  createElement: mocks.createElement,
  createImage: vi.fn(),
  lazyHTMLElement: () => () => ({ append: vi.fn() }),
}));
vi.mock("./area-filter.ts", () => ({
  updateAreaFilterOptions: mocks.updateAreaFilterOptions,
}));
vi.mock("./dropdown.ts", () => ({
  initDropdown: vi.fn(),
}));

/** Imports a fresh module, like opening the page again. */
async function openPage() {
  vi.resetModules();
  const checkbox = new FakeCheckbox();
  mocks.createElement.mockImplementation((tag) =>
    tag === "input" ? checkbox : {},
  );
  const dropdown = await import("./dlc-dropdown.ts");
  dropdown.initDLCDropdown();
  return {
    ...dropdown,
    checkbox,
    setChecked: (checked: boolean) => {
      checkbox.checked = checked;
      checkbox.onChange?.();
    },
  };
}

function saveOfVersion(version: string | undefined) {
  return {
    context: {
      saveData: {
        playerData: {
          version,
        },
      },
    },
  } as unknown as LoadedSave;
}

const BEFORE_DLC = saveOfVersion("1.0.30000");
const WITH_DLC = saveOfVersion("1.1.33502");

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
  vi.unstubAllGlobals();
});

describe("DLC dropdown", () => {
  test("shows every DLC by default", async () => {
    const { checkbox, getDLCFilter } = await openPage();
    expect(checkbox.checked).toBe(true);
    expect(getDLCFilter()).toStrictEqual(["sea-of-sorrow"]);
  });

  test("keeps the choice of the user after the page is reopened", async () => {
    const { setChecked } = await openPage();
    setChecked(false);
    expect(storage.get(STORAGE_KEYS.dlcFilter)).toBe("[]");
    expect(mocks.updateAreaFilterOptions).toHaveBeenLastCalledWith([]);

    const { checkbox, getDLCFilter } = await openPage();
    expect(checkbox.checked).toBe(false);
    expect(getDLCFilter()).toStrictEqual([]);
  });

  test("an uploaded save checks and unchecks the DLCs by its version", async () => {
    const { checkbox, getDLCFilter, matchDLCFilterToSave } = await openPage();
    matchDLCFilterToSave(BEFORE_DLC, true);
    expect(checkbox.checked).toBe(false);
    expect(getDLCFilter()).toStrictEqual([]);

    matchDLCFilterToSave(WITH_DLC, true);
    expect(checkbox.checked).toBe(true);
    expect(getDLCFilter()).toStrictEqual(["sea-of-sorrow"]);
  });

  test("reading the same save again keeps the choice of the user", async () => {
    const { checkbox, setChecked, matchDLCFilterToSave } = await openPage();
    matchDLCFilterToSave(WITH_DLC, true);
    setChecked(false);

    matchDLCFilterToSave(WITH_DLC, false);
    expect(checkbox.checked).toBe(false);

    matchDLCFilterToSave(WITH_DLC, true);
    expect(checkbox.checked).toBe(true);
  });

  test("checks a DLC once the game is updated to a version with it", async () => {
    const { checkbox, matchDLCFilterToSave } = await openPage();
    matchDLCFilterToSave(BEFORE_DLC, true);

    matchDLCFilterToSave(WITH_DLC, false);
    expect(checkbox.checked).toBe(true);
  });

  test("a save without a version changes nothing", async () => {
    const { checkbox, setChecked, matchDLCFilterToSave } = await openPage();
    setChecked(false);
    matchDLCFilterToSave(saveOfVersion(undefined), true);
    expect(checkbox.checked).toBe(false);
  });
});
