import { describe, expect, test, vi } from "vitest";
import type { SaveAnalysis } from "../analysis/analyze-save.ts";
import type { ItemResult } from "../analysis/evaluate-item.ts";
import { getItemKey } from "../analysis/items.ts";
import { flagItem } from "../analysis/test-fixtures.ts";
import type { Category } from "../types/Category.ts";
import type { Item } from "../types/Item.ts";
import type { CategorySection } from "./category-section.ts";
import { updateCategorySection } from "./category-section.ts";

const mocks = vi.hoisted(() => ({
  createItemCard: vi.fn((card: { item: { id: string } }) => card.item.id),
}));

vi.mock("../components/item-card.ts", () => ({
  createItemCard: mocks.createItemCard,
}));

/** The parts of an element that `updateCategorySection` uses. */
class FakeElement {
  textContent = "";
  children: readonly unknown[] = [];
  readonly classes = new Set<string>();
  readonly classList = {
    toggle: (className: string, force: boolean) => {
      if (force) {
        this.classes.add(className);
      } else {
        this.classes.delete(className);
      }
    },
  };

  replaceChildren(...children: readonly unknown[]) {
    this.children = children;
  }
}

function fakeSection(category: Category) {
  const elements = {
    count: new FakeElement(),
    heading: new FakeElement(),
    percent:
      category.completionPercent === undefined ? undefined : new FakeElement(),
    section: new FakeElement(),
    subgrid: new FakeElement(),
  };
  const categorySection = {
    category,
    countText: "",
    ...elements,
  } as unknown as CategorySection;
  return {
    categorySection,
    elements,
  };
}

function analysisWith(
  results: ReadonlyArray<[Item, ItemResult["status"]]>,
): SaveAnalysis {
  const items: Record<string, ItemResult> = {};
  for (const [item, status] of results) {
    items[getItemKey(item)] = {
      value: undefined,
      secrets: [],
      status,
      countsAsObtained: status === "done",
    };
  }
  return {
    mode: "normal",
    stats: undefined,
    items,
  };
}

const OPTIONS = {
  acts: [1, 2, 3],
  manual: false,
  showMissingOnly: false,
  spoilerOn: true,
} as const;

describe("updateCategorySection", () => {
  const a = flagItem("a");
  const b = flagItem("b");
  const category: Category = {
    completionPercent: 1,
    items: [a, b],
    label: "Things",
  };
  const analysis = analysisWith([
    [a, "done"],
    [b, "missing"],
  ]);

  test("shows the count, the completion and the cards", () => {
    const { categorySection, elements } = fakeSection(category);
    const cardCount = updateCategorySection(
      categorySection,
      analysis,
      OPTIONS,
      true,
    );

    expect(cardCount).toBe(2);
    expect(categorySection.countText).toBe("1/2");
    expect(elements.count.textContent).toBe(" 1/2");
    expect(elements.percent?.textContent).toBe("1% / 2%");
    expect(elements.section.classes.has("hidden")).toBe(false);
    expect(elements.subgrid.children).toStrictEqual(["a", "b"]);
  });

  test("only counts the cards when they are not shown", () => {
    const { categorySection, elements } = fakeSection(category);
    const cardCount = updateCategorySection(
      categorySection,
      analysis,
      OPTIONS,
      false,
    );

    expect(cardCount).toBe(2);
    expect(elements.subgrid.children).toStrictEqual([]);
  });

  test("hides the section when the filters leave no cards", () => {
    const { categorySection, elements } = fakeSection(category);
    const cardCount = updateCategorySection(
      categorySection,
      analysis,
      {
        ...OPTIONS,
        acts: [],
      },
      true,
    );

    expect(cardCount).toBe(0);
    expect(elements.section.classes.has("hidden")).toBe(true);
  });

  test("shows only the total completion without progress", () => {
    const { categorySection, elements } = fakeSection(category);
    updateCategorySection(categorySection, undefined, OPTIONS, true);

    expect(elements.percent?.textContent).toBe("2%");
  });
});
