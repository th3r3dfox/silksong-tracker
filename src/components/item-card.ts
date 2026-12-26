import type { CategoryCard } from "../analysis/category.ts";
import { createElement, createIcon } from "../app/elements.ts";
import { getAssetSrc } from "../asset-paths.ts";
import { ACT_ROMAN_NUMERALS } from "../types/Act.ts";
import type { Item } from "../types/Item.ts";
import type { CornerIcon } from "./corner-icon.ts";
import { createCornerIcon } from "./corner-icon.ts";
import { markAsItemIcon } from "./icon-fallback.ts";
import { showItemModal } from "./item-modal.ts";
import { getItemStatuses } from "./item-statuses.ts";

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
  readonly cornerIcon: CornerIcon | undefined;
}

const cardData = new WeakMap<Element, CardData>();

/** Each state is also the CSS class of the card. Only locked cards hide the item icon. */
type CardState = "done" | "accepted" | "unobtainable" | "unlocked" | "locked";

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
  outOfReach,
}: CategoryCard): readonly HTMLSpanElement[] {
  return getItemStatuses(item, outOfReach).map(
    ({ badgeClass, badge, label, description }) => {
      const span = createElement("span", badgeClass, badge);
      span.title = `${label}: ${description}`;
      return span;
    },
  );
}

export function createItemCard(
  card: CategoryCard,
  options: CardOptions,
  cornerIcon?: CornerIcon,
): HTMLDivElement {
  const { item, result, outOfReach } = card;
  const state = getCardState(card, options);
  const div = createElement("div", `item-card ${state}`);
  div.classList.toggle("out-of-reach", outOfReach);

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

  if (cornerIcon !== undefined) {
    div.append(createCornerIcon(cornerIcon));
  }

  // Bosses and wishes that are detected by their journal kill have no Hornet description. They are
  // either done or not, so they get no kill counter.
  if (
    !options.manual
    && (item.type === "highScore"
      || (item.type === "journal" && item.hornetDescription !== undefined))
  ) {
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
    cornerIcon,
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
    const onCornerIconClick = data.cornerIcon?.onClick;
    if (
      onCornerIconClick !== undefined
      && target.closest(".corner-icon") !== null
    ) {
      onCornerIconClick();
      return;
    }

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
