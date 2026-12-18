import {
  getCategoryView,
  isObtainedIn,
  matchesMode,
} from "../analysis/category.ts";
import {
  CATEGORY_GROUPS,
  getManualKey,
  isToolUpgrade,
} from "../analysis/items.ts";
import { getAssetSrc, resolveIconSrc } from "../asset-paths.ts";
import {
  formatPercent,
  getCategoryCompletion,
  getItemCompletionPercent,
} from "../completion.ts";
import { getStoredActFilter } from "../components/acts-dropdown.ts";
import { getAreaFilter } from "../components/area-filter.ts";
import { showItemModal } from "../components/item-modal.ts";
import {
  getActiveAnalysis,
  isManualMode,
  toggleManualItem,
} from "../components/manual-mode.ts";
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
import { getHTMLElement } from "../elements.ts";
import { notifyProgressChanged } from "../events.ts";
import type { Category } from "../types/Category.ts";
import type { Item } from "../types/Item.ts";
import { createElement, createIcon } from "../utils.ts";

const allProgressGrid = getHTMLElement("allprogress-grid");

const ROMAN_ACTS = {
  1: "I",
  2: "II",
  3: "III",
} as const;

/** For each manual tracking key, the functions that re-render the sections containing that item. */
const sectionRenderers = new Map<string, Array<() => unknown>>();

/** The table of contents link of each category heading. */
let tocLinks: ReadonlyMap<HTMLElement, HTMLAnchorElement> = new Map();

function getCompletionTooltip(category: Category, percent: number): string {
  const needed = category.completionItemsNeeded;
  return needed === undefined
    ? "Adds to the in-game completion percentage"
    : `Every ${needed} add ${formatPercent(percent * needed)} to the in-game completion percentage`;
}

/** The completion percentage and tooltip of each item that counts towards completion. */
const completionBadges: ReadonlyMap<
  Item,
  { readonly percent: number; readonly tooltip: string }
> = (() => {
  const badges = new Map<Item, { percent: number; tooltip: string }>();
  for (const { categories } of CATEGORY_GROUPS) {
    for (const category of categories) {
      for (const item of category.items) {
        const percent = getItemCompletionPercent(category, item);
        if (percent !== undefined && percent > 0) {
          badges.set(item, {
            percent,
            tooltip: getCompletionTooltip(category, percent),
          });
        }
      }
    }
  }
  return badges;
})();

function updateTocLink(heading: HTMLElement, text: string) {
  const tocLink = tocLinks.get(heading);
  if (tocLink !== undefined) {
    tocLink.textContent = text;
  }
}

export function updateTabProgress(): void {
  const spoilerOn = showSpoilers.checked;
  const showMissingOnly = showOnlyMissing.checked;
  const viewOptions = {
    acts: getStoredActFilter(),
    area: getAreaFilter(),
    showMissingOnly,
  };
  allProgressGrid.replaceChildren();
  sectionRenderers.clear();
  tocLinks = new Map();
  resetVirtualBlocks();

  const tocGroups: TocGroup[] = [];

  for (const { categories, title } of CATEGORY_GROUPS) {
    const categoryHeader = createElement("h2", "category-header", title);
    allProgressGrid.append(categoryHeader);
    const tocSections: Array<TocGroup["sections"][number]> = [];
    tocGroups.push({
      sections: tocSections,
      heading: categoryHeader,
      label: title,
    });

    for (const category of categories) {
      const { items } = category;

      const count = createElement("span", "category-count");
      const heading = createElement(
        "h3",
        "category-title",
        category.label,
        count,
      );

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

      // This closure depends on the variables of the current loop iteration.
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
        const visible = block.mounted
          ? renderGenericGrid(subgrid, view.cards, spoilerOn)
          : view.cards.length;
        block.cardCount = visible;
        section.style.display = showMissingOnly && visible === 0 ? "none" : "";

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
        const renderers = sectionRenderers.get(getManualKey(item)) ?? [];
        renderers.push(() => {
          renderSection(block);
        });
        sectionRenderers.set(getManualKey(item), renderers);
      }

      const { filteredItems, visible } = renderSection(block);

      if (filteredItems.length === 0 || (showMissingOnly && visible === 0)) {
        continue;
      }

      section.append(subgrid);
      allProgressGrid.append(section);
      observeVirtualBlock(block);
      tocSections.push({
        heading,
        label: category.label,
        text: getTocText(),
      });
    }
  }

  estimateVirtualBlockHeights();

  tocLinks = buildTOC(tocGroups);
}

function onManualToggle(item: Item) {
  toggleManualItem(getManualKey(item));

  // Only re-render the sections that contain this item, since rebuilding the whole tab is slow.
  const renderers = sectionRenderers.get(getManualKey(item)) ?? [];
  for (const renderSection of renderers) {
    renderSection();
  }

  notifyProgressChanged();
}

export function initProgressTab(): void {
  // One delegated listener per event type, instead of several per card.
  allProgressGrid.addEventListener("click", handleGridClick);
  allProgressGrid.addEventListener("mouseover", handleGridMouseOver);
  allProgressGrid.addEventListener("mouseout", handleGridMouseOut);
}

// DOM elements are mutable.
// eslint-disable-next-line complete/type-declaration-immutability
interface CardData {
  readonly item: Item;
  readonly img: HTMLImageElement;
  readonly iconPath: string;
  readonly lockedPath: string;
  /** Whether the real icon is shown while hovering (locked cards only). */
  readonly revealOnHover: boolean;
}

const cardData = new WeakMap<Element, CardData>();

function getCardFromEvent(
  event: Event,
): { card: Element; data: CardData } | undefined {
  if (!(event.target instanceof Element)) {
    return undefined;
  }

  const card = event.target.closest(".item-card");
  if (card === null) {
    return undefined;
  }

  const data = cardData.get(card);
  return data === undefined
    ? undefined
    : {
        card,
        data,
      };
}

function handleGridClick(event: MouseEvent) {
  const found = getCardFromEvent(event);
  if (found === undefined || !(event.target instanceof Element)) {
    return;
  }

  const { card, data } = found;
  if (
    event.target.closest(".manual-info-btn") !== null
    || !card.classList.contains("manual-toggle")
  ) {
    showItemModal(data.item);
    return;
  }

  onManualToggle(data.item);
}

function handleGridMouseOver(event: MouseEvent) {
  const found = getCardFromEvent(event);
  if (found === undefined) {
    return;
  }

  const { card, data } = found;
  if (!(data.revealOnHover && card.classList.contains("locked"))) {
    return;
  }

  data.img.src = data.iconPath;
  card.classList.remove("locked");
}

function handleGridMouseOut(event: MouseEvent) {
  const found = getCardFromEvent(event);
  if (found === undefined) {
    return;
  }

  const { card, data } = found;
  const movedWithinCard =
    event.relatedTarget instanceof Node && card.contains(event.relatedTarget);
  if (
    movedWithinCard
    || !data.revealOnHover
    || card.classList.contains("locked")
  ) {
    return;
  }

  data.img.src = data.lockedPath;

  // Reading the layout forces a reflow, so that the transition to the locked state plays again.
  data.img.getBoundingClientRect();

  card.classList.add("locked");
}

/**
 * Renders a grid of items (e.g. bosses, relics, tools, etc.) with their unlock states.
 *
 * @returns The number of items rendered.
 */
function renderGenericGrid(
  containerElement: HTMLElement,
  cards: ReturnType<typeof getCategoryView>["cards"],
  spoilerOn: boolean,
): number {
  containerElement.replaceChildren();

  const manual = isManualMode();
  const tracking = getActiveAnalysis() !== undefined;

  let renderedCount = 0;

  for (const { item, result, excludedByGroup } of cards) {
    const div = createElement("div", "item-card");

    // Upgrade marker (only for tools that are upgrades of other ones).
    if (isToolUpgrade(item)) {
      const upgradeIcon = createElement(
        "span",
        "upgrade-icon",
        createIcon("fa-arrow-up"),
      );
      upgradeIcon.title = "Upgrade of another tool";
      div.append(upgradeIcon);
    }

    // Act label (ACT I / II / III).
    div.append(
      createElement(
        "span",
        `act-label act-${item.act}`,
        `ACT ${ROMAN_ACTS[item.act]}`,
      ),
    );

    const img = document.createElement("img");
    img.alt = item.label;
    img.loading = "lazy";
    img.decoding = "async";

    const { value = 0, status } = result;
    const isDone = status === "done";
    const isAccepted = status === "inProgress";

    // Unobtainable icon
    if (item.unobtainable === true) {
      const unob = createElement(
        "span",
        "missable-icon unobtainable-icon",
        createIcon("fa-code-branch"),
      );
      unob.title =
        "Mutually exclusive item - only one of these can be obtained";
      div.append(unob);
    }

    if (excludedByGroup) {
      div.classList.add("unobtainable", "done");
    }

    // Missable icon
    if (item.missable === true) {
      const warn = createElement("span", "missable-icon", "!");
      warn.title = "Missable item - can be permanently lost";
      div.append(warn);
    }

    // Icon handling
    const iconPath = resolveIconSrc(item.icon);
    const lockedPath = getAssetSrc("icons/locked.png");
    let revealOnHover = false;

    if (isDone) {
      img.src = iconPath;
      div.classList.add("done");
    } else if (isAccepted) {
      img.src = iconPath;
      div.classList.add("accepted");
    } else if (tracking && item.unobtainable === true) {
      img.src = iconPath;
      div.classList.add("unobtainable");
    } else if (spoilerOn) {
      img.src = iconPath;
      div.classList.add("unlocked");
    } else {
      img.src = lockedPath;
      div.classList.add("locked");
      revealOnHover = true;
    }

    div.append(img, createElement("div", "title", item.label));

    const completionBadge = completionBadges.get(item);
    if (completionBadge !== undefined) {
      const percentBadge = createElement(
        "span",
        "completion-percent",
        `+${formatPercent(completionBadge.percent)}`,
      );
      percentBadge.title = completionBadge.tooltip;
      div.append(percentBadge);
    }

    // Journal counter
    if (!manual && item.type === "journal") {
      div.append(
        createElement(
          "span",
          "journal-counter",
          value >= item.required ? String(value) : `${value}/${item.required}`,
        ),
      );
    }

    if (manual) {
      div.classList.add("manual-toggle");
      div.title = isDone ? "Click to unmark" : "Click to mark as collected";

      const infoButton = createElement(
        "button",
        "manual-info-btn",
        createIcon("fa-circle-info"),
      );
      infoButton.type = "button";
      infoButton.title = "Show details";
      infoButton.setAttribute("aria-label", `Show details for ${item.label}`);
      div.append(infoButton);
    }

    cardData.set(div, {
      item,
      img,
      iconPath,
      lockedPath,
      revealOnHover,
    });
    containerElement.append(div);
    renderedCount++;
  }

  return renderedCount;
}
