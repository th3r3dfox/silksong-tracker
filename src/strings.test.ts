import { describe, expect, test } from "vitest";
import { CATEGORY_GROUPS } from "./analysis/items.ts";
import { createHeadingId, formatSlug, fuzzyMatch } from "./strings.ts";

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

describe("formatSlug", () => {
  test("capitalizes each word", () => {
    expect(formatSlug("silk-hearts")).toBe("Silk Hearts");
  });
});

describe("fuzzyMatch", () => {
  test("matches a substring in any case", () => {
    expect(fuzzyMatch("Silk Spear", "spea")).toBe(true);
    expect(fuzzyMatch("silk spear", "SPEA")).toBe(true);
  });

  test("does not match short patterns that are not a substring", () => {
    expect(fuzzyMatch("Silk Spear", "ks")).toBe(false);
  });

  test("matches characters in order within a short span", () => {
    expect(fuzzyMatch("Mossberry Stew Recipe", "msb")).toBe(true);
  });

  test("does not match characters spread over most of the text", () => {
    expect(fuzzyMatch("Silk Spear", "ssp")).toBe(false);
  });
});
