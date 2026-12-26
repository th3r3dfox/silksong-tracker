import { describe, expect, test } from "vitest";
import { AREAS, getAreaDLC, getItemArea } from "./areas.ts";
import { ALL_ITEMS } from "./items.ts";
import { findItem } from "./test-fixtures.ts";

test("only the areas of the Sea of Sorrow belong to a DLC", () => {
  const dlcAreas = AREAS.filter((area) => getAreaDLC(area) !== undefined);
  expect(dlcAreas.toSorted()).toStrictEqual([
    "Drowned Depths",
    "Pharloom Bay",
    "Scourer's Fort",
    "Undersea",
  ]);
});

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
