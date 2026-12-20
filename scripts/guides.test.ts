import { describe, expect, test } from "vitest";
import { DATA_FILES } from "../src/analysis/items.ts";
import { countItems, getGuides, MIN_ITEMS } from "./guides.ts";

const GUIDES = getGuides();

function getGuide(slug: string) {
  const guide = GUIDES.find((other) => other.slug === slug);
  if (guide === undefined) {
    throw new Error(`There is no guide with the slug: ${slug}`);
  }
  return guide;
}

describe("getGuides", () => {
  test("merges the categories of a file into one guide", () => {
    const { groups } = getGuide("bosses");
    expect(groups.map(({ label }) => label)).toStrictEqual(
      DATA_FILES.bosses.map(({ label }) => label),
    );
    expect(groups.map(({ items }) => items)).toStrictEqual(
      DATA_FILES.bosses.map(({ items }) => items),
    );
  });

  test("uses the name that players search for", () => {
    expect(getGuide("spool-fragments").label).toBe("Spool Fragments");
    expect(GUIDES.map(({ slug }) => slug)).not.toContain("silk-spools");
  });

  test("leaves out the excluded and the very small categories", () => {
    expect(GUIDES.map(({ label }) => label)).not.toContain("Materium");
    expect(
      Math.min(...GUIDES.map((guide) => countItems(guide))),
    ).toBeGreaterThanOrEqual(MIN_ITEMS);
  });

  test("has the completion total of a category that counts towards it", () => {
    const category = DATA_FILES.main.find(
      ({ label }) => label === "Mask Shards",
    );
    const { completionItemsNeeded = 1, completionPercent = 0 } = category ?? {};
    const { completionTotal, groups } = getGuide("mask-shards");
    const itemCount = groups.flatMap(({ items }) => items).length;
    expect(completionTotal).toBeGreaterThan(0);
    expect(completionTotal).toBeCloseTo(
      (itemCount / completionItemsNeeded) * completionPercent,
    );
    expect(getGuide("bosses").completionTotal).toBeUndefined();
  });
});
