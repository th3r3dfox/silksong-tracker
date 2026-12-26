import { beforeEach, describe, expect, test, vi } from "vitest";
import { ITEMS_BY_KEY } from "../analysis/items.ts";
import { flagItem } from "../analysis/test-fixtures.ts";
import { getCornerIcon } from "./corner-icon.ts";

const mocks = vi.hoisted(() => ({ showItemModal: vi.fn() }));

vi.mock("./item-modal.ts", () => ({ showItemModal: mocks.showItemModal }));

describe("getCornerIcon", () => {
  beforeEach(() => {
    mocks.showItemModal.mockClear();
  });

  test("returns nothing for an item without a corner icon", () => {
    expect(getCornerIcon(flagItem("a"))).toBeUndefined();
  });

  test("only shows an image that is not of a required item", () => {
    const item = flagItem("a", {
      cornerIcon: "misc/favicon.png",
      requires: ["flag:lure-lava"],
    });

    expect(getCornerIcon(item)).toStrictEqual({ icon: "misc/favicon.png" });
  });

  test("names the required item and opens it when clicked", () => {
    const cornerIcon = getCornerIcon(
      flagItem("a", {
        cornerIcon: "lures/Lava_Lure.png",
        requires: ["flag:lure-lava"],
      }),
    );

    expect(cornerIcon?.tooltip).toBe("Requires Lava Lure");
    expect(mocks.showItemModal).not.toHaveBeenCalled();

    cornerIcon?.onClick?.();

    expect(mocks.showItemModal).toHaveBeenCalledExactlyOnceWith(
      ITEMS_BY_KEY.get("flag:lure-lava"),
    );
  });
});
