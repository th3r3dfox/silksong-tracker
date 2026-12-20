import {
  getCategoryCompletionIn,
  getCategoryView,
} from "../analysis/category.ts";
import { formatPercent } from "../analysis/completion.ts";
import { CATEGORY_GROUPS, getItemKey } from "../analysis/items.ts";
import { createElement, getHTMLElement } from "../app/elements.ts";
import { notifyProgressChanged, onReachabilityLoaded } from "../app/events.ts";
import {
  getActiveAnalysis,
  isManualMode,
  toggleManualItem,
} from "../app/manual-marks.ts";
import { getActiveOutOfReachKeys } from "../app/out-of-reach.ts";
import { getActFilter } from "../components/acts-dropdown.ts";
import { getAreaFilter } from "../components/area-filter.ts";
import { createItemCard, initItemCardEvents } from "../components/item-card.ts";
import { isShowOnlyMissing } from "../components/show-only-missing.ts";
import { isShowSpoilers } from "../components/show-spoilers.ts";
import type { TocGroup } from "../components/toc.ts";
import { buildTOC } from "../components/toc.ts";
import type { VirtualBlock } from "../components/virtual-blocks.ts";
import {
  createVirtualBlock,
  estimateVirtualBlockHeights,
  observeVirtualBlock,
  renderVirtualBlock,
  resetVirtualBlocks,
} from "../components/virtual-blocks.ts";
import type { Act } from "../types/Act.ts";
import type { Category } from "../types/Category.ts";
import type { Item } from "../types/Item.ts";

const allProgressGrid = getHTMLElement("allprogress-grid");

// The blocks are mutable.
// eslint-disable-next-line complete/type-declaration-immutability
interface RenderedSection {
  readonly itemKeys: ReadonlySet<string>;
  readonly block: VirtualBlock;
}

let renderedSections: RenderedSection[] = [];

/** The table of contents link of each category heading. */
let tocLinks: ReadonlyMap<HTMLElement, HTMLAnchorElement> = new Map();

function updateTocLink(heading: HTMLElement, text: string, isHidden: boolean) {
  const tocLink = tocLinks.get(heading);
  if (tocLink === undefined) {
    return;
  }

  tocLink.textContent = text;
  tocLink.parentElement?.classList.toggle("hidden", isHidden);
}

interface ViewOptions {
  readonly acts: readonly Act[];
  readonly area: string | undefined;
  readonly showMissingOnly: boolean;
  readonly spoilerOn: boolean;
}

// DOM elements are mutable.
// eslint-disable-next-line complete/type-declaration-immutability
interface CategorySection {
  readonly category: Category;
  readonly section: HTMLElement;
  readonly heading: HTMLElement;
  readonly count: HTMLElement;
  /** Undefined if the category does not count towards the in-game completion percentage. */
  readonly percent: HTMLElement | undefined;
  readonly subgrid: HTMLElement;
}

/** Creates the elements of a category, without its progress and its cards. */
function createCategorySection(category: Category): CategorySection {
  const count = createElement("span", "category-count");
  const heading = createElement("h3", "category-title", category.label, count);

  let percent: HTMLElement | undefined;
  if (category.completionPercent !== undefined) {
    percent = createElement("span", "category-percent");
    percent.title = "Counts towards the in-game completion percentage";
    heading.append(percent);
  }

  const section = createElement("div", "main-section-block", heading);
  if (category.description !== undefined) {
    section.append(
      createElement("p", "category-description", category.description),
    );
  }
  const subgrid = createElement("div", "grid");
  section.append(subgrid);

  return {
    category,
    section,
    heading,
    count,
    percent,
    subgrid,
  };
}

function getTocText({ category, count }: CategorySection): string {
  return `${category.label}${count.textContent}`;
}

/**
 * Shows the current progress of a category, and its cards if `showCards` is true.
 *
 * @returns The number of cards, even if they are not shown.
 */
function updateCategorySection(
  categorySection: CategorySection,
  viewOptions: ViewOptions,
  showCards: boolean,
): number {
  const { category, section, heading, count, percent, subgrid } =
    categorySection;
  const analysis = getActiveAnalysis();
  const { cards, obtained, total } = getCategoryView(analysis, category.items, {
    ...viewOptions,
    outOfReachKeys: getActiveOutOfReachKeys(),
  });
  count.textContent = ` ${obtained}/${total}`;

  const completion = getCategoryCompletionIn(analysis, category);
  if (percent !== undefined && completion !== undefined) {
    percent.textContent =
      analysis === undefined
        ? formatPercent(completion.total)
        : `${formatPercent(completion.obtained)} / ${formatPercent(completion.total)}`;
  }

  const isHidden = cards.length === 0 && viewOptions.showMissingOnly;
  section.style.display = isHidden ? "none" : "";
  updateTocLink(heading, getTocText(categorySection), isHidden);

  // A manual toggle updates every section containing the item, including off-screen ones, which
  // only need their count updated.
  if (showCards) {
    const cardOptions = {
      manual: isManualMode(),
      spoilerOn: viewOptions.spoilerOn,
    };
    subgrid.replaceChildren(
      ...cards.map((card) => createItemCard(card, cardOptions)),
    );
  }
  return cards.length;
}

/**
 * Adds the section of a category to the page and registers it to be updated when an item is
 * toggled.
 *
 * @returns Undefined if the filters leave nothing to show in the category.
 */
function addCategorySection(
  category: Category,
  viewOptions: ViewOptions,
): TocGroup["sections"][number] | undefined {
  const categorySection = createCategorySection(category);
  const { section, heading, subgrid } = categorySection;

  // Blocks start unmounted; the observer mounts the ones near the viewport.
  const block = createVirtualBlock(section, subgrid, (mounted) =>
    updateCategorySection(categorySection, viewOptions, mounted),
  );
  if (block.cardCount === 0) {
    return undefined;
  }

  renderedSections.push({
    itemKeys: new Set(category.items.map((item) => getItemKey(item))),
    block,
  });
  allProgressGrid.append(section);
  observeVirtualBlock(block);

  return {
    heading,
    label: category.label,
    text: getTocText(categorySection),
  };
}

export function updateTabProgress(): void {
  const viewOptions: ViewOptions = {
    acts: getActFilter(),
    area: getAreaFilter(),
    showMissingOnly: isShowOnlyMissing(),
    spoilerOn: isShowSpoilers(),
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
      const tocSection = addCategorySection(category, viewOptions);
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
  updateSections(
    ({ itemKeys, block }) => block.mounted || itemKeys.has(itemKey),
  );

  notifyProgressChanged();
}

function updateSections(shouldUpdate: (section: RenderedSection) => boolean) {
  for (const section of renderedSections) {
    if (shouldUpdate(section)) {
      renderVirtualBlock(section.block);
    }
  }
}

export function initProgressTab(): void {
  onReachabilityLoaded(() => {
    updateSections(({ block }) => block.mounted);
  });
  initItemCardEvents(allProgressGrid, onManualToggle);
}
