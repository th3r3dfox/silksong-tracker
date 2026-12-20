import { CATEGORY_GROUPS, getItemKey } from "../analysis/items.ts";
import { createElement, getHTMLElement } from "../app/elements.ts";
import { notifyProgressChanged, onReachabilityLoaded } from "../app/events.ts";
import { toggleManualItem } from "../app/manual-marks.ts";
import { getActFilter } from "../components/acts-dropdown.ts";
import { getAreaFilter } from "../components/area-filter.ts";
import { initItemCardEvents } from "../components/item-card.ts";
import { isShowOnlyMissing } from "../components/show-only-missing.ts";
import { isShowSpoilers } from "../components/show-spoilers.ts";
import type { TocGroup, TocSection } from "../components/toc.ts";
import { buildTOC } from "../components/toc.ts";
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
import type { ViewOptions } from "./category-section.ts";
import {
  createCategorySection,
  updateCategorySection,
} from "./category-section.ts";

const allProgressGrid = getHTMLElement("allprogress-grid");
const allProgressEmpty = getHTMLElement("allprogress-empty");

// The blocks are mutable.
// eslint-disable-next-line complete/type-declaration-immutability
interface RenderedSection {
  readonly itemKeys: ReadonlySet<string>;
  readonly block: VirtualBlock;
  readonly tocSection: TocSection;
}

// eslint-disable-next-line complete/type-declaration-immutability
interface RenderedGroup {
  readonly heading: HTMLElement;
  /** Only the categories that had something to show when the tab was rendered. */
  readonly sections: readonly RenderedSection[];
}

let renderedGroups: readonly RenderedGroup[] = [];

/** The table of contents link of each group and category heading. */
let tocLinks: ReadonlyMap<HTMLElement, HTMLAnchorElement> = new Map();

function setTocLinkHidden(heading: HTMLElement, isHidden: boolean) {
  tocLinks.get(heading)?.parentElement?.classList.toggle("hidden", isHidden);
}

function setTocLinkText(heading: HTMLElement, text: string) {
  const tocLink = tocLinks.get(heading);
  if (tocLink !== undefined) {
    tocLink.textContent = text;
  }
}

/** Hides the groups with nothing to show, and shows a message if that is all of them. */
function updateGroupVisibility() {
  let isEmpty = true;
  for (const { heading, sections } of renderedGroups) {
    const isHidden = sections.every(({ block }) => block.cardCount === 0);
    heading.classList.toggle("hidden", isHidden);
    setTocLinkHidden(heading, isHidden);
    isEmpty &&= isHidden;
  }
  allProgressEmpty.classList.toggle("hidden", !isEmpty);
}

/**
 * Adds the section of a category to the page.
 *
 * @returns Undefined if the filters leave nothing to show in the category.
 */
function addCategorySection(
  category: Category,
  viewOptions: ViewOptions,
): RenderedSection | undefined {
  const categorySection = createCategorySection(category);
  const { section, heading, subgrid } = categorySection;

  // Blocks start unmounted; the observer mounts the ones near the viewport.
  let tocText = category.label;
  const block = createVirtualBlock(section, subgrid, (mounted) => {
    const { cardCount, countText } = updateCategorySection(
      categorySection,
      viewOptions,
      mounted,
    );
    tocText = `${category.label} ${countText}`;
    setTocLinkText(heading, tocText);
    setTocLinkHidden(heading, cardCount === 0);
    return cardCount;
  });
  if (block.cardCount === 0) {
    return undefined;
  }

  allProgressGrid.append(section);
  observeVirtualBlock(block);

  return {
    itemKeys: new Set(category.items.map((item) => getItemKey(item))),
    block,
    tocSection: {
      heading,
      label: category.label,
      text: tocText,
    },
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
  tocLinks = new Map();
  resetVirtualBlocks();

  const groups: RenderedGroup[] = [];
  const tocGroups: TocGroup[] = [];

  for (const { categories, title } of CATEGORY_GROUPS) {
    const categoryHeader = createElement("h2", "category-header", title);
    allProgressGrid.append(categoryHeader);

    const sections: RenderedSection[] = [];
    for (const category of categories) {
      const section = addCategorySection(category, viewOptions);
      if (section !== undefined) {
        sections.push(section);
      }
    }

    groups.push({
      heading: categoryHeader,
      sections,
    });
    tocGroups.push({
      sections: sections.map(({ tocSection }) => tocSection),
      heading: categoryHeader,
      label: title,
    });
  }

  estimateVirtualBlockHeights();

  renderedGroups = groups;
  tocLinks = buildTOC(tocGroups);
  updateGroupVisibility();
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
  updateGroupVisibility();
}

export function initProgressTab(): void {
  onReachabilityLoaded(() => {
    updateSections(({ block }) => block.mounted);
  });
  initItemCardEvents(allProgressGrid, onManualToggle);
}
