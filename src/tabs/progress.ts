import {
  getCategoryCompletionIn,
  getCategoryView,
} from "../analysis/category.ts";
import { formatPercent } from "../analysis/completion.ts";
import { CATEGORY_GROUPS, getItemKey } from "../analysis/items.ts";
import { getActFilter } from "../components/acts-dropdown.ts";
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
  getActiveOutOfReachKeys,
  isManualMode,
  toggleManualItem,
} from "../manual-marks.ts";
import type { Act } from "../types/Act.ts";
import type { Category } from "../types/Category.ts";
import type { Item } from "../types/Item.ts";

const allProgressGrid = getHTMLElement("allprogress-grid");

// The blocks are mutable.
// eslint-disable-next-line complete/type-declaration-immutability
interface RenderedSection {
  readonly itemKeys: ReadonlySet<string>;
  readonly block: VirtualBlock;
  readonly render: () => void;
}

let renderedSections: RenderedSection[] = [];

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
 * Creates the section of a category and registers it to be re-rendered when an item is toggled.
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

  const section = createElement("div", "main-section-block", heading);
  if (category.description !== undefined) {
    section.append(
      createElement("p", "category-description", category.description),
    );
  }
  const subgrid = createElement("div", "grid");

  const getTocText = () => `${category.label}${count.textContent}`;

  const renderSection = (block: VirtualBlock) => {
    const analysis = getActiveAnalysis();
    const view = getCategoryView(analysis, items, {
      ...viewOptions,
      outOfReachKeys: getActiveOutOfReachKeys(),
    });
    count.textContent = ` ${view.obtained}/${view.total}`;

    const completion = getCategoryCompletionIn(analysis, category);
    if (percentSpan !== undefined && completion !== undefined) {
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
      };
      subgrid.replaceChildren(
        ...view.cards.map((card) => createItemCard(card, cardOptions)),
      );
    }
    const visible = view.cards.length;
    block.cardCount = visible;
    section.style.display =
      visible === 0 && viewOptions.showMissingOnly ? "none" : "";

    return visible;
  };

  // Blocks start unmounted; the observer mounts the ones near the viewport.
  const block = createVirtualBlock(section, subgrid, (mountedBlock) => {
    renderSection(mountedBlock);
  });

  renderedSections.push({
    itemKeys: new Set(items.map((item) => getItemKey(item))),
    block,
    render: () => {
      renderSection(block);
    },
  });

  if (renderSection(block) === 0) {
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
    acts: getActFilter(),
    area: getAreaFilter(),
    showMissingOnly: showOnlyMissing.checked,
    spoilerOn: showSpoilers.checked,
  };
  allProgressGrid.replaceChildren();
  renderedSections = [];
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
  const itemKey = getItemKey(item);
  toggleManualItem(itemKey);

  // Rebuilding the whole tab is slow, so only the sections that can change are re-rendered: the
  // ones that contain this item, for their count, and the mounted ones, since any item can change
  // which cards are out of reach.
  for (const { itemKeys, block, render } of renderedSections) {
    if (block.mounted || itemKeys.has(itemKey)) {
      render();
    }
  }

  notifyProgressChanged();
}

export function initProgressTab(): void {
  initItemCardEvents(allProgressGrid, onManualToggle);
}
