import { describe, expect, test } from "vitest";
import { AREAS, getItemArea } from "./areas.ts";
import { ALL_ITEMS } from "./items.ts";
import { findItem } from "./test-fixtures.ts";

describe("getItemArea", () => {
  test("every area is one of the Rooms list areas", () => {
    for (const item of ALL_ITEMS) {
      const area = getItemArea(item);
      if (area !== undefined) {
        expect(AREAS).toContain(area);
      }
    }
  });

  test("uses the area of the item's room", () => {
    const item = findItem(
      "geoRock",
      (element) => element.scene === "Bone_East_08",
    );
    expect(getItemArea(item)).toBe("Far Fields");
  });
});
