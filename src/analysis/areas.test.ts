import { describe, expect, test } from "vitest";
import { AREAS, getItemArea } from "./areas.ts";
import { collectAllItems } from "./items.ts";

describe("getItemArea", () => {
  test("every area is one of the Rooms list areas", () => {
    for (const item of collectAllItems()) {
      const area = getItemArea(item);
      if (area !== undefined) {
        expect(AREAS).toContain(area);
      }
    }
  });

  test("uses the area of the item's room", () => {
    const item = collectAllItems().find(
      (element) =>
        element.type !== "sceneVisited"
        && "scene" in element
        && element.scene === "Bone_East_08",
    );
    expect(item).toBeDefined();
    if (item !== undefined) {
      expect(getItemArea(item)).toBe("Far Fields");
    }
  });
});
