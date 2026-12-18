import {
  getCategoryView,
  isObtainedIn,
  matchesMode,
} from "../analysis/category.ts";
import {
  formatPercent,
  getCategoryCompletion,
} from "../analysis/completion.ts";
import { CATEGORY_GROUPS, getItemKey } from "../analysis/items.ts";
import { getStoredActFilter } from "../components/acts-dropdown.ts";
import { getAreaFilter } from "../components/area-filter.ts";
import { createItemCard, initItemCardEvents } from "../components/item-card.ts";
import { showOnlyMissing } from "../components/show-only-missing.ts";
import { showSpoilers } from "../components/show-spoilers.ts";
import type { TocGroup } from "../components/toc.ts";
import { buildTOC } from "../components/toc.ts";
import type { VirtualBlock } from "../components/virtual-blocks.ts";
import {
  createVirtualBlock,
  estimateVirtualBlockHeights,
  observeVirtualBlock,
  resetVirtualBlocks,
} from "../components/virtual-blocks.ts";
import { createElement, getHTMLElement } from "../elements.ts";
import { notifyProgressChanged } from "../events.ts";
import {
  getActiveAnalysis,
  isManualMode,
  toggleManualItem,
} from "../manual-marks.ts";
import type { Act } from "../types/Act.ts";
import type { Category } from "../types/Category.ts";
import type { Item } from "../types/Item.ts";

const allProgressGrid = getHTMLElement("allprogress-grid");

/** For each item key, the functions that re-render the sections containing that item. */
const sectionRenderers = new Map<string, Array<() => unknown>>();

/** The table of contents link of each category heading. */
let tocLinks: ReadonlyMap<HTMLElement, HTMLAnchorElement> = new Map();

function updateTocLink(heading: HTMLElement, text: string) {
  const tocLink = tocLinks.get(heading);
  if (tocLink !== undefined) {
    tocLink.textContent = text;
  }
}

interface ViewOptions {
  readonly acts: readonly Act[];
  readonly area: string | undefined;
  readonly showMissingOnly: boolean;
  readonly spoilerOn: boolean;
}

/**
 * Creates the section of a category and registers it to be re-rendered when one of its items is
 * toggled.
 *
 * @returns Undefined if the filters leave nothing to show in the category.
 */
function createCategorySection(
  category: Category,
  viewOptions: ViewOptions,
): TocGroup["sections"][number] | undefined {
  const { items } = category;

  const count = createElement("span", "category-count");
  const heading = createElement("h3", "category-title", category.label, count);

  let percentSpan: HTMLSpanElement | undefined;
  if (category.completionPercent !== undefined) {
    percentSpan = createElement("span", "category-percent");
    percentSpan.title = "Counts towards the in-game completion percentage";
    heading.append(percentSpan);
  }

  const section = createElement(
    "div",
    "main-section-block",
    heading,
    createElement("p", "category-description", category.description),
  );
  const subgrid = createElement("div", "grid");

  const getTocText = () => `${category.label}${count.textContent}`;

  const renderSection = (block: VirtualBlock) => {
    const analysis = getActiveAnalysis();
    const view = getCategoryView(analysis, items, viewOptions);
    count.textContent = ` ${view.obtained}/${view.total}`;

    if (percentSpan !== undefined) {
      const completion = getCategoryCompletion(
        category,
        items.filter((item) => matchesMode(analysis, item)),
        (item) => isObtainedIn(analysis, item),
      );
      percentSpan.textContent =
        analysis === undefined
          ? formatPercent(completion.total)
          : `${formatPercent(completion.obtained)} / ${formatPercent(completion.total)}`;
    }

    updateTocLink(heading, getTocText());

    // A manual toggle re-renders every section containing the item, including off-screen ones,
    // which only need their count updated.
    if (block.mounted) {
      const cardOptions = {
        manual: isManualMode(),
        spoilerOn: viewOptions.spoilerOn,
        tracking: analysis !== undefined,
      };
      subgrid.replaceChildren(
        ...view.cards.map((card) => createItemCard(card, cardOptions)),
      );
    }
    const visible = view.cards.length;
    block.cardCount = visible;
    section.style.display =
      visible === 0 && viewOptions.showMissingOnly ? "none" : "";

    return {
      filteredItems: view.items,
      visible,
    };
  };

  // Blocks start unmounted; the observer mounts the ones near the viewport.
  const block = createVirtualBlock(section, subgrid, (mountedBlock) => {
    renderSection(mountedBlock);
  });

  for (const item of items) {
    const itemKey = getItemKey(item);
    const renderers = sectionRenderers.get(itemKey) ?? [];
    renderers.push(() => renderSection(block));
    sectionRenderers.set(itemKey, renderers);
  }

  const { filteredItems, visible } = renderSection(block);
  if (
    filteredItems.length === 0
    || (visible === 0 && viewOptions.showMissingOnly)
  ) {
    return undefined;
  }

  section.append(subgrid);
  allProgressGrid.append(section);
  observeVirtualBlock(block);

  return {
    heading,
    label: category.label,
    text: getTocText(),
  };
}

export function updateTabProgress(): void {
  const viewOptions: ViewOptions = {
    acts: getStoredActFilter(),
    area: getAreaFilter(),
    showMissingOnly: showOnlyMissing.checked,
    spoilerOn: showSpoilers.checked,
  };
  allProgressGrid.replaceChildren();
  sectionRenderers.clear();
  tocLinks = new Map();
  resetVirtualBlocks();

  const tocGroups: TocGroup[] = [];

  for (const { categories, title } of CATEGORY_GROUPS) {
    const categoryHeader = createElement("h2", "category-header", title);
    allProgressGrid.append(categoryHeader);

    const sections: Array<TocGroup["sections"][number]> = [];
    for (const category of categories) {
      const tocSection = createCategorySection(category, viewOptions);
      if (tocSection !== undefined) {
        sections.push(tocSection);
      }
    }

    tocGroups.push({
      sections,
      heading: categoryHeader,
      label: title,
    });
  }

  estimateVirtualBlockHeights();

  tocLinks = buildTOC(tocGroups);
}

function onManualToggle(item: Item) {
  toggleManualItem(getItemKey(item));

  // Only re-render the sections that contain this item, since rebuilding the whole tab is slow.
  const renderers = sectionRenderers.get(getItemKey(item)) ?? [];
  for (const renderSection of renderers) {
    renderSection();
  }

  notifyProgressChanged();
}

export function initProgressTab(): void {
  initItemCardEvents(allProgressGrid, onManualToggle);
}
