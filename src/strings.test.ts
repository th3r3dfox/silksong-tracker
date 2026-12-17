import { describe, expect, test } from "vitest";
import { CATEGORY_GROUPS } from "./analysis/items.ts";
import { createHeadingId } from "./strings.ts";

describe("createHeadingId", () => {
  test("uses the label", () => {
    expect(createHeadingId("Boss Variants", new Set())).toBe(
      "section-boss-variants",
    );
  });

  test("removes characters that are not allowed", () => {
    expect(createHeadingId("Hunter's Journal", new Set())).toBe(
      "section-hunters-journal",
    );
  });

  test("adds a number when the ID is taken", () => {
    const usedIds = new Set(["section-bosses", "section-bosses-2"]);
    expect(createHeadingId("Bosses", usedIds)).toBe("section-bosses-3");
  });

  // Mirrors the Progress tab, which has a heading for each group followed by one for each of its
  // categories.
  test("gives every heading of the Progress tab a unique ID", () => {
    const usedIds = new Set<string>();
    const labels = CATEGORY_GROUPS.flatMap(({ categories, title }) => [
      title,
      ...categories.map((category) => category.label),
    ]);

    for (const label of labels) {
      usedIds.add(createHeadingId(label, usedIds));
    }

    expect(usedIds.size).toBe(labels.length);
    expect(usedIds).toContain("section-bosses-2");
  });
});
