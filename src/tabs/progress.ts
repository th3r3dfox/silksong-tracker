import {
  getCategoryView,
  isObtainedIn,
  matchesMode,
} from "../analysis/category.ts";
import { CATEGORY_GROUPS, getManualKey } from "../analysis/items.ts";
import { resolveIconSrc } from "../asset-paths.ts";
import {
  formatPercent,
  getCategoryCompletion,
  getItemCompletionPercent,
} from "../completion.ts";
import { getStoredActFilter } from "../components/acts-dropdown.ts";
import { showItemModal } from "../components/item-modal.ts";
import {
  getActiveAnalysis,
  isManualMode,
  toggleManualItem,
} from "../components/manual-mode.ts";
import { showOnlyMissing } from "../components/show-only-missing.ts";
import { showSpoilers } from "../components/show-spoilers.ts";
import {
  buildDynamicTOC,
  getHeadingText,
  initScrollSpy,
} from "../components/toc.ts";
import type { VirtualBlock } from "../components/virtual-blocks.ts";
import {
  createVirtualBlock,
  estimateVirtualBlockHeights,
  observeVirtualBlock,
  resetVirtualBlocks,
} from "../components/virtual-blocks.ts";
import { BASE_PATH } from "../constants.ts";
import { allProgressGrid, tocList } from "../elements.ts";
import { notifyProgressChanged } from "../progress-events.ts";
import type { Category } from "../types/Category.ts";
import type { Item } from "../types/Item.ts";
import { createIcon } from "../utils.ts";

const ROMAN_ACTS = {
  1: "I",
  2: "II",
  3: "III",
} as const;

/** For each manual tracking key, the functions that re-render the sections containing that item. */
const sectionRenderers = new Map<string, Array<() => unknown>>();

/** The completion percentage and tooltip of each item that counts towards completion. */
const completionBadges = new Map<Item, { percent: number; tooltip: string }>();

function getCompletionTooltip(category: Category, percent: number): string {
  const needed = category.completionItemsNeeded;
  return needed === undefined
    ? "Adds to the in-game completion percentage"
    : `Every ${needed} add ${formatPercent(percent * needed)} to the in-game completion percentage`;
}

export function updateTabProgress(): void {
  initProgressListeners();
  const spoilerOn = showSpoilers.checked;
  const showMissingOnly = showOnlyMissing.checked;
  allProgressGrid.replaceChildren();
  sectionRenderers.clear();
  resetVirtualBlocks();

  for (const { categories, title } of CATEGORY_GROUPS) {
    const categoryHeader = document.createElement("h2");
    categoryHeader.className = "category-header";
    categoryHeader.textContent = title;
    categoryHeader.style.marginTop = "2rem";
    categoryHeader.style.marginBottom = "1rem";
    allProgressGrid.append(categoryHeader);

    for (const category of categories) {
      const section = document.createElement("div");
      section.className = "main-section-block";

      const heading = document.createElement("h3");
      heading.className = "category-title";
      heading.textContent = category.label;

      const { items } = category;

      const count = document.createElement("span");
      count.className = "category-count";
      heading.append(count);

      for (const item of items) {
        const percent = getItemCompletionPercent(category, item);
        if (percent !== undefined && percent > 0) {
          completionBadges.set(item, {
            percent,
            tooltip: getCompletionTooltip(category, percent),
          });
        }
      }

      let percentSpan: HTMLSpanElement | undefined;
      if (category.completionPercent !== undefined) {
        percentSpan = document.createElement("span");
        percentSpan.className = "category-percent";
        percentSpan.title = "Counts towards the in-game completion percentage";
        heading.append(percentSpan);
      }

      section.append(heading);

      const desc = document.createElement("p");
      desc.className = "category-description";
      desc.textContent = category.description;
      section.append(desc);

      const subgrid = document.createElement("div");
      subgrid.className = "grid";

      // This closure depends on the variables of the current loop iteration.
      const renderSection = (block: VirtualBlock) => {
        const analysis = getActiveAnalysis();
        const view = getCategoryView(analysis, items, {
          acts: getStoredActFilter(),
          showMissingOnly,
        });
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

        if (heading.id !== "") {
          const tocLink = tocList.querySelector(
            `a[href="#${CSS.escape(heading.id)}"]`,
          );
          if (tocLink !== null) {
            tocLink.textContent = getHeadingText(heading);
          }
        }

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
    }
  }

  estimateVirtualBlockHeights();

  buildDynamicTOC();
  initScrollSpy();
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

let progressListenerRegistered = false;

function initProgressListeners() {
  if (progressListenerRegistered) {
    return;
  }
  progressListenerRegistered = true;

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

  const card = event.target.closest(".boss");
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
    let flag: string | undefined;
    if (item.type === "sceneVisited" || item.type === "anyOf") {
      flag = undefined;
    } else if (item.type === "key" && "flags" in item && item.flags) {
      flag = item.flags.join("|");
    } else {
      const { flag: itemFlag } = item;
      flag = itemFlag;
    }

    const div = document.createElement("div");
    div.className = "boss";

    // Upgrade marker (only for tools that are upgrades of other ones).
    if (item.type === "tool" && item.upgradeOf !== undefined) {
      const upgradeIcon = document.createElement("span");
      upgradeIcon.className = "upgrade-icon";
      upgradeIcon.title = "Upgrade of another tool";
      upgradeIcon.append(createIcon("fa-arrow-up"));
      div.append(upgradeIcon);
    }

    // Act label (ACT I / II / III).
    const actLabel = document.createElement("span");
    actLabel.className = `act-label act-${item.act}`;
    actLabel.textContent = `ACT ${ROMAN_ACTS[item.act]}`;
    div.append(actLabel);

    div.dataset["flag"] = flag;
    if (typeof item.group === "string" && item.group.trim() !== "") {
      div.dataset["group"] = item.group;
    }

    const img = document.createElement("img");
    img.alt = item.label;
    img.loading = "lazy";
    img.decoding = "async";

    const { value, status } = result;
    const isDone = status === "done";
    const isAccepted = status === "inProgress";

    // Unobtainable icon
    if (item.unobtainable === true) {
      const unob = document.createElement("span");
      unob.className = "missable-icon unobtainable-icon";
      unob.title =
        "Mutually exclusive item - only one of these can be obtained";
      unob.append(createIcon("fa-code-branch"));
      div.append(unob);
    }

    if (excludedByGroup) {
      div.classList.add("unobtainable", "done");
    }

    // Missable icon
    if (item.missable === true) {
      const warn = document.createElement("span");
      warn.className = "missable-icon";
      warn.title = "Missable item - can be permanently lost";
      warn.textContent = "!";
      div.append(warn);
    }

    // Icon handling
    const iconPath = resolveIconSrc(item.icon);
    const lockedPath = `${BASE_PATH}/assets/icons/locked.png`;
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

    // Title
    const title = document.createElement("div");
    title.className = "title";
    title.textContent = item.label;
    div.append(img, title);

    const completionBadge = completionBadges.get(item);
    if (completionBadge !== undefined) {
      const percentBadge = document.createElement("span");
      percentBadge.className = "completion-percent";
      percentBadge.title = completionBadge.tooltip;
      percentBadge.textContent = `+${formatPercent(completionBadge.percent)}`;
      div.append(percentBadge);
    }

    // Journal counter
    if (!manual && item.type === "journal") {
      const current = Number.isFinite(Number(value)) ? Number(value) : 0;
      const counter = document.createElement("span");
      counter.className = "journal-counter";
      counter.textContent =
        current >= item.required
          ? String(current)
          : `${current}/${item.required}`;
      div.append(counter);
    }

    if (manual) {
      div.classList.add("manual-toggle");
      div.title = isDone ? "Click to unmark" : "Click to mark as collected";

      const infoButton = document.createElement("button");
      infoButton.type = "button";
      infoButton.className = "manual-info-btn";
      infoButton.title = "Show details";
      infoButton.setAttribute("aria-label", `Show details for ${item.label}`);
      infoButton.append(createIcon("fa-circle-info"));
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
