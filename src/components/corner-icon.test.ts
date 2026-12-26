import { beforeEach, describe, expect, test, vi } from "vitest";
import { analysisWith, findItem, flagItem } from "../analysis/test-fixtures.ts";
import { getCornerIcon } from "./corner-icon.ts";

const mocks = vi.hoisted(() => ({ showItemModal: vi.fn() }));

vi.mock("./item-modal.ts", () => ({ showItemModal: mocks.showItemModal }));

const lure = findItem("flag", ({ id }) => id === "lure-lava");
const reelbug = flagItem("a", {
  cornerIcon: lure.icon,
  requires: ["flag:lure-lava"],
});

describe("getCornerIcon", () => {
  beforeEach(() => {
    mocks.showItemModal.mockClear();
  });

  test("returns nothing for an item without a corner icon", () => {
    expect(getCornerIcon(flagItem("a"), undefined, true)).toBeUndefined();
  });

  test("only shows an image that is not of a required item", () => {
    const item = flagItem("a", {
      cornerIcon: "misc/favicon.png",
      requires: ["flag:lure-lava"],
    });

    expect(getCornerIcon(item, undefined, false)).toStrictEqual({
      icon: "misc/favicon.png",
    });
  });

  test("names the required item and opens it when clicked", () => {
    const cornerIcon = getCornerIcon(reelbug, undefined, true);

    expect(cornerIcon?.tooltip).toBe("Requires Lava Lure");
    expect(mocks.showItemModal).not.toHaveBeenCalled();

    cornerIcon?.onClick?.();

    expect(mocks.showItemModal).toHaveBeenCalledExactlyOnceWith(lure);
  });

  test("hides a missing required item until hover while spoilers are off", () => {
    const missing = analysisWith([[lure, "missing"]]);
    const done = analysisWith([[lure, "done"]]);

    expect(getCornerIcon(reelbug, undefined, false)?.revealOnHover).toBe(true);
    expect(getCornerIcon(reelbug, missing, false)?.revealOnHover).toBe(true);
    expect(getCornerIcon(reelbug, missing, true)?.revealOnHover).toBe(false);
    expect(getCornerIcon(reelbug, done, false)?.revealOnHover).toBe(false);
  });
});
