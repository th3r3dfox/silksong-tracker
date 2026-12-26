import { ITEMS_BY_KEY } from "../analysis/items.ts";
import { createElement, createImage } from "../app/elements.ts";
import { getAssetSrc } from "../asset-paths.ts";
import type { Item } from "../types/Item.ts";
import { markAsItemIcon } from "./icon-fallback.ts";
import { showItemModal } from "./item-modal.ts";

/** An extra image in the bottom right corner of a card. */
export interface CornerIcon {
  /** The path of the image in the "assets" folder. */
  readonly icon: string;
  readonly tooltip?: string;
  /** Called instead of the click action of the card. */
  readonly onClick?: () => void;
}

/** If the image is of an item that is needed for this one, it names that item and opens it. */
export function getCornerIcon({
  cornerIcon,
  requires,
}: Item): CornerIcon | undefined {
  if (cornerIcon === undefined) {
    return undefined;
  }

  const requiredItem = requires
    ?.map((key) => ITEMS_BY_KEY.get(key))
    .find((item) => item?.icon === cornerIcon);
  if (requiredItem === undefined) {
    return { icon: cornerIcon };
  }

  return {
    icon: cornerIcon,
    tooltip: `Requires ${requiredItem.label}`,
    onClick: () => {
      showItemModal(requiredItem);
    },
  };
}

/** Creates a button if the icon can be clicked. The card handles the click. */
export function createCornerIcon({
  icon,
  tooltip,
  onClick,
}: CornerIcon): HTMLElement {
  const img = createImage(getAssetSrc(icon), "", tooltip);
  markAsItemIcon(img);

  if (onClick === undefined) {
    const span = createElement("span", "corner-icon", img);
    span.title = tooltip ?? "";
    return span;
  }

  const button = createElement("button", "corner-icon", img);
  button.type = "button";
  button.title = tooltip ?? "";
  return button;
}
