import { CATEGORY_GROUPS, getItemKey } from "../analysis/items.ts";
import { getActiveAnalysis } from "../app/active-analysis.ts";
import { createElement, lazyHTMLElement } from "../app/elements.ts";
import { notifyProgressChanged, onReachabilityLoaded } from "../app/events.ts";
import { isManualMode, toggleManualItem } from "../app/manual-marks.ts";
import { getActiveOutOfReachKeys } from "../app/out-of-reach.ts";
import { getActFilter } from "../components/acts-dropdown.ts";
import { getAreaFilter } from "../components/area-filter.ts";
import { getDLCFilter } from "../components/dlc-dropdown.ts";
import {
  isShowOnlyMissing,
  isShowSpoilers,
} from "../components/filter-checkboxes.ts";
import { initItemCardEvents } from "../components/item-card.ts";
import type { TocGroup } from "../components/toc.ts";
import {
  buildTOC,
  initToc,
  setTocEntryHidden,
  setTocEntryText,
} from "../components/toc.ts";
import type { VirtualBlock } from "../components/virtual-blocks.ts";
import {
  createVirtualBlock,
  estimateVirtualBlockHeights,
  observeVirtualBlock,
  renderVirtualBlock,
  resetVirtualBlocks,
} from "../components/virtual-blocks.ts";
import type { Category } from "../types/Category.ts";
import type { Item } from "../types/Item.ts";
import type {
  CategorySection,
  CategorySectionOptions,
} from "./category-section.ts";
import {
  createCategorySection,
  updateCategorySection,
} from "./category-section.ts";

const getAllProgressGrid = lazyHTMLElement("allprogress-grid");
const getAllProgressEmpty = lazyHTMLElement("allprogress-empty");

/** The options that stay the same until the tab is rendered again. */
type ProgressFilters = Omit<
  CategorySectionOptions,
  "manual" | "outOfReachKeys"
>;

// The blocks are mutable.
// eslint-disable-next-line complete/type-declaration-immutability
interface RenderedSection {
  readonly itemKeys: ReadonlySet<string>;
  readonly block: VirtualBlock;
  readonly categorySection: CategorySection;
}

// eslint-disable-next-line complete/type-declaration-immutability
interface RenderedGroup {
  readonly title: string;
  readonly heading: HTMLElement;
  /**
   * Only the categories that had cards when the tab was rendered. Until the next render, the
   * filters stay the same and a manual toggle can only remove cards (with "show only missing", only
   * the cards of missing items can be clicked), so the other categories cannot get any.
   */
  readonly sections: readonly RenderedSection[];
}

let renderedGroups: readonly RenderedGroup[] = [];

/**
 * Updates the table of contents to match the sections, hides the groups with nothing to show, and
 * shows a message if that is all of them.
 */
function syncGroupVisibilityAndToc() {
  let isEmpty = true;
  for (const { heading, sections } of renderedGroups) {
    for (const { block, categorySection } of sections) {
      const { category, heading: sectionHeading, countText } = categorySection;
      setTocEntryText(sectionHeading, `${category.label} ${countText}`);
      setTocEntryHidden(sectionHeading, block.cardCount === 0);
    }

    const isHidden = sections.every(({ block }) => block.cardCount === 0);
    heading.classList.toggle("hidden", isHidden);
    setTocEntryHidden(heading, isHidden);
    isEmpty &&= isHidden;
  }
  getAllProgressEmpty().classList.toggle("hidden", !isEmpty);
}

/**
 * Adds the section of a category to the page.
 *
 * @returns Undefined if the filters leave nothing to show in the category.
 */
function addCategorySection(
  category: Category,
  filters: ProgressFilters,
): RenderedSection | undefined {
  const categorySection = createCategorySection(category);
  const { section, subgrid } = categorySection;

  // Blocks start unmounted; the observer mounts the ones near the viewport. A block can be rendered
  // long after the tab, so the progress is read when it is.
  const block = createVirtualBlock(section, subgrid, (mounted) => {
    const analysis = getActiveAnalysis();
    return updateCategorySection(
      categorySection,
      analysis,
      {
        ...filters,
        manual: isManualMode(),
        outOfReachKeys: getActiveOutOfReachKeys(),
      },
      mounted,
    );
  });
  if (block.cardCount === 0) {
    return undefined;
  }

  getAllProgressGrid().append(section);
  observeVirtualBlock(block);

  return {
    itemKeys: new Set(category.items.map((item) => getItemKey(item))),
    block,
    categorySection,
  };
}

export function updateTabProgress(): void {
  const filters: ProgressFilters = {
    spoilerOn: isShowSpoilers(),
    acts: getActFilter(),
    area: getAreaFilter(),
    dlcs: getDLCFilter(),
    showMissingOnly: isShowOnlyMissing(),
  };
  getAllProgressGrid().replaceChildren();
  resetVirtualBlocks();

  const groups: RenderedGroup[] = [];
  for (const { categories, title } of CATEGORY_GROUPS) {
    const heading = createElement("h2", "group-header", title);
    getAllProgressGrid().append(heading);

    const sections: RenderedSection[] = [];
    for (const category of categories) {
      const section = addCategorySection(category, filters);
      if (section !== undefined) {
        sections.push(section);
      }
    }

    groups.push({
      title,
      heading,
      sections,
    });
  }

  estimateVirtualBlockHeights();

  renderedGroups = groups;
  buildTOC(groups.map((group) => getTocGroup(group)));
  syncGroupVisibilityAndToc();
}

function getTocGroup({ title, heading, sections }: RenderedGroup): TocGroup {
  return {
    sections: sections.map(({ categorySection }) => ({
      heading: categorySection.heading,
      label: categorySection.category.label,
    })),
    heading,
    label: title,
  };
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
  for (const { sections } of renderedGroups) {
    for (const section of sections) {
      if (shouldUpdate(section)) {
        renderVirtualBlock(section.block);
      }
    }
  }
  syncGroupVisibilityAndToc();
}

export function initProgressTab(): void {
  initToc();
  onReachabilityLoaded(() => {
    updateSections(({ block }) => block.mounted);
  });
  initItemCardEvents(getAllProgressGrid(), onManualToggle);
}
