import type { getCategoryView } from "../analysis/category.ts";
import { COMPLETION_PERCENTS, formatPercent } from "../analysis/completion.ts";
import { isToolUpgrade } from "../analysis/items.ts";
import { getAssetSrc } from "../asset-paths.ts";
import { createElement, createIcon } from "../elements.ts";
import { ACT_ROMAN_NUMERALS } from "../types/Act.ts";
import type { Category } from "../types/Category.ts";
import type { Item } from "../types/Item.ts";
import { showItemModal } from "./item-modal.ts";

const LOCKED_ICON_SRC = getAssetSrc("icons/locked.png");

type CategoryViewCard = ReturnType<typeof getCategoryView>["cards"][number];

export interface CardOptions {
  readonly manual: boolean;
  readonly tracking: boolean;
  readonly spoilerOn: boolean;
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

/** Each state is also the CSS class of the card. Only locked cards hide the item icon. */
type CardState = "done" | "accepted" | "unobtainable" | "unlocked" | "locked";

function getCompletionTooltip(category: Category, percent: number): string {
  const needed = category.completionItemsNeeded;
  return needed === undefined
    ? "Adds to the in-game completion percentage"
    : `Every ${needed} add ${formatPercent(percent * needed)} to the in-game completion percentage`;
}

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
  if (tracking && item.group !== undefined) {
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

export function createItemCard(
  card: CategoryViewCard,
  options: CardOptions,
): HTMLDivElement {
  const { item, result, excludedByGroup, outOfReach } = card;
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

  if (item.group !== undefined) {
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

  if (outOfReach && !excludedByGroup) {
    div.classList.add("out-of-reach");
    div.append(
      createBadge(
        "out-of-reach-icon",
        createIcon("fa-lock"),
        "Out of reach - cannot be reached yet with the abilities and items you have (no tricks or glitches)",
      ),
    );
  }

  const state = getCardState(card, options);
  div.classList.add(state);

  const iconPath = getAssetSrc(item.icon);
  const img = createElement("img", "");
  img.alt = item.label;
  img.loading = "lazy";
  img.decoding = "async";
  img.src = state === "locked" ? LOCKED_ICON_SRC : iconPath;

  div.append(img, createElement("div", "title", item.label));

  const completion = COMPLETION_PERCENTS.get(item);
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

function handleMouseOver(event: MouseEvent) {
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

function handleMouseOut(event: MouseEvent) {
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

/**
 * Handles the cards inside a container with one delegated listener per event type, instead of
 * several per card. A click shows the item's details, or toggles it in manual mode.
 */
export function initItemCardEvents(
  container: HTMLElement,
  onManualToggle: (item: Item) => void,
): void {
  container.addEventListener("click", (event) => {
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
  });
  container.addEventListener("mouseover", handleMouseOver);
  container.addEventListener("mouseout", handleMouseOut);
}
