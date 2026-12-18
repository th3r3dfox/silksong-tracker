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
  getCompletionPercents,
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
import { ACT_ROMAN_NUMERALS } from "../types/Act.ts";
import type { Category } from "../types/Category.ts";
import type { Item } from "../types/Item.ts";
import { createElement, createIcon } from "../utils.ts";

const allProgressGrid = getHTMLElement("allprogress-grid");

const LOCKED_ICON_SRC = getAssetSrc("icons/locked.png");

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

const completionPercents = getCompletionPercents(
  CATEGORY_GROUPS.flatMap(({ categories }) => categories),
);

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

  data.img.src = LOCKED_ICON_SRC;

  // Reading the layout forces a reflow, so that the transition to the locked state plays again.
  data.img.getBoundingClientRect();

  card.classList.add("locked");
}

type CategoryViewCard = ReturnType<typeof getCategoryView>["cards"][number];

interface CardOptions {
  readonly manual: boolean;
  readonly tracking: boolean;
  readonly spoilerOn: boolean;
}

/** Each state is also the CSS class of the card. Only locked cards hide the item icon. */
type CardState = "done" | "accepted" | "unobtainable" | "unlocked" | "locked";

function getCardState(
  { item, result }: CategoryViewCard,
  { tracking, spoilerOn }: CardOptions,
): CardState {
  if (result.status === "done") {
    return "done";
  }
  if (result.status === "inProgress") {
    return "accepted";
  }
  if (tracking && item.unobtainable === true) {
    return "unobtainable";
  }
  return spoilerOn ? "unlocked" : "locked";
}

function createBadge(
  className: string,
  content: Node | string,
  title: string,
): HTMLSpanElement {
  const badge = createElement("span", className, content);
  badge.title = title;
  return badge;
}

function createInfoButton(item: Item): HTMLButtonElement {
  const button = createElement(
    "button",
    "manual-info-btn",
    createIcon("fa-circle-info"),
  );
  button.type = "button";
  button.title = "Show details";
  button.setAttribute("aria-label", `Show details for ${item.label}`);
  return button;
}

function createItemCard(
  card: CategoryViewCard,
  options: CardOptions,
): HTMLDivElement {
  const { item, result, excludedByGroup } = card;
  const div = createElement("div", "item-card");

  if (isToolUpgrade(item)) {
    div.append(
      createBadge(
        "upgrade-icon",
        createIcon("fa-arrow-up"),
        "Upgrade of another tool",
      ),
    );
  }

  div.append(
    createElement(
      "span",
      `act-label act-${item.act}`,
      `ACT ${ACT_ROMAN_NUMERALS[item.act]}`,
    ),
  );

  if (item.unobtainable === true) {
    div.append(
      createBadge(
        "missable-icon unobtainable-icon",
        createIcon("fa-code-branch"),
        "Mutually exclusive item - only one of these can be obtained",
      ),
    );
  }

  if (excludedByGroup) {
    div.classList.add("unobtainable", "done");
  }

  if (item.missable === true) {
    div.append(
      createBadge(
        "missable-icon",
        "!",
        "Missable item - can be permanently lost",
      ),
    );
  }

  const state = getCardState(card, options);
  div.classList.add(state);

  const iconPath = resolveIconSrc(item.icon);
  const img = document.createElement("img");
  img.alt = item.label;
  img.loading = "lazy";
  img.decoding = "async";
  img.src = state === "locked" ? LOCKED_ICON_SRC : iconPath;

  div.append(img, createElement("div", "title", item.label));

  const completion = completionPercents.get(item);
  if (completion !== undefined) {
    div.append(
      createBadge(
        "completion-percent",
        `+${formatPercent(completion.percent)}`,
        getCompletionTooltip(completion.category, completion.percent),
      ),
    );
  }

  if (!options.manual && item.type === "journal") {
    const value = result.value ?? 0;
    div.append(
      createElement(
        "span",
        "journal-counter",
        value >= item.required ? String(value) : `${value}/${item.required}`,
      ),
    );
  }

  if (options.manual) {
    div.classList.add("manual-toggle");
    div.title =
      result.status === "done"
        ? "Click to unmark"
        : "Click to mark as collected";
    div.append(createInfoButton(item));
  }

  cardData.set(div, {
    item,
    img,
    iconPath,
    revealOnHover: state === "locked",
  });
  return div;
}

/**
 * Renders a grid of items (e.g. bosses, relics, tools, etc.) with their unlock states.
 *
 * @returns The number of items rendered.
 */
function renderGenericGrid(
  containerElement: HTMLElement,
  cards: readonly CategoryViewCard[],
  spoilerOn: boolean,
): number {
  const options: CardOptions = {
    manual: isManualMode(),
    tracking: getActiveAnalysis() !== undefined,
    spoilerOn,
  };
  containerElement.replaceChildren(
    ...cards.map((card) => createItemCard(card, options)),
  );
  return cards.length;
}
