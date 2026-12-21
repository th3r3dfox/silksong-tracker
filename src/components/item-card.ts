import type { CategoryCard } from "../analysis/category.ts";
import { COMPLETION_PERCENTS } from "../analysis/completion.ts";
import { isToolUpgrade } from "../analysis/items.ts";
import { createElement, createIcon } from "../app/elements.ts";
import { getAssetSrc } from "../asset-paths.ts";
import { formatPercent } from "../strings.ts";
import { ACT_ROMAN_NUMERALS } from "../types/Act.ts";
import type { Category } from "../types/Category.ts";
import type { Item } from "../types/Item.ts";
import { markAsItemIcon } from "./icon-fallback.ts";
import { showItemModal } from "./item-modal.ts";

const LOCKED_ICON_SRC = getAssetSrc("icons/locked.png");

interface CardOptions {
  readonly manual: boolean;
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
  { result, excludedByGroup }: CategoryCard,
  { spoilerOn }: CardOptions,
): CardState {
  if (excludedByGroup) {
    return "unobtainable";
  }
  if (result.status === "done") {
    return "done";
  }
  if (result.status === "inProgress") {
    return "accepted";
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

/** The icons in the corners of a card, and how much the item adds to the completion percentage. */
function createBadges({
  item,
  excludedByGroup,
  outOfReach,
}: CategoryCard): readonly HTMLSpanElement[] {
  const badges: HTMLSpanElement[] = [];

  if (isToolUpgrade(item)) {
    badges.push(
      createBadge(
        "upgrade-icon",
        createIcon("fa-arrow-up"),
        "Upgrade of another tool",
      ),
    );
  }

  if (item.group !== undefined) {
    badges.push(
      createBadge(
        "exclusive-icon",
        createIcon("fa-code-branch"),
        "Mutually exclusive item - only one of these can be obtained",
      ),
    );
  }

  if (item.missable === true) {
    badges.push(
      createBadge(
        "missable-icon",
        "!",
        "Missable item - can be permanently lost",
      ),
    );
  }

  if (outOfReach && !excludedByGroup) {
    badges.push(
      createBadge(
        "out-of-reach-icon",
        createIcon("fa-lock"),
        "Out of reach - cannot be reached yet with the abilities and items you have (no tricks or glitches)",
      ),
    );
  }

  const completion = COMPLETION_PERCENTS.get(item);
  if (completion !== undefined) {
    badges.push(
      createBadge(
        "card-pill completion-percent",
        `+${formatPercent(completion.percent)}`,
        getCompletionTooltip(completion.category, completion.percent),
      ),
    );
  }

  return badges;
}

export function createItemCard(
  card: CategoryCard,
  options: CardOptions,
): HTMLDivElement {
  const { item, result, excludedByGroup, outOfReach } = card;
  const state = getCardState(card, options);
  const div = createElement("div", `item-card ${state}`);
  div.classList.toggle("out-of-reach", outOfReach && !excludedByGroup);

  const iconPath = getAssetSrc(item.icon);
  const img = createElement("img", "");
  markAsItemIcon(img);
  img.alt = item.label;
  img.loading = "lazy";
  img.decoding = "async";
  img.src = state === "locked" ? LOCKED_ICON_SRC : iconPath;

  div.append(
    createElement(
      "span",
      `act-label act-${item.act}`,
      `ACT ${ACT_ROMAN_NUMERALS[item.act]}`,
    ),
    img,
    createElement("div", "title", item.label),
    ...createBadges(card),
  );

  if (!options.manual && item.type === "journal") {
    const value = result.value ?? 0;
    div.append(
      createElement(
        "span",
        "card-pill journal-counter",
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

/** Also returns the target of the event, which is an element inside the card. */
function getCardFromEvent(
  event: Event,
): { card: Element; data: CardData; target: Element } | undefined {
  const { target } = event;
  if (!(target instanceof Element)) {
    return undefined;
  }

  const card = target.closest(".item-card");
  if (card === null) {
    return undefined;
  }

  const data = cardData.get(card);
  return data === undefined
    ? undefined
    : {
        card,
        data,
        target,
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
    if (found === undefined) {
      return;
    }

    const { card, data, target } = found;
    if (
      target.closest(".manual-info-btn") !== null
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
