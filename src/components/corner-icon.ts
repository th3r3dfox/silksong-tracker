import type { SaveAnalysis } from "../analysis/analyze-save.ts";
import { isObtainedIn } from "../analysis/analyze-save.ts";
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
  /** Whether it is hidden until the mouse is over the card. */
  readonly revealOnHover?: boolean;
}

export function getCornerIcon(
  { cornerIcon, requires }: Item,
  analysis: SaveAnalysis | undefined,
  spoilerOn: boolean,
): CornerIcon | undefined {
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
    revealOnHover: !spoilerOn && !isObtainedIn(analysis, requiredItem),
  };
}

export function createCornerIcon({
  icon,
  tooltip,
  onClick,
  revealOnHover = false,
}: CornerIcon): HTMLElement {
  const className = revealOnHover
    ? "corner-icon reveal-on-hover"
    : "corner-icon";
  const img = createImage(getAssetSrc(icon), "", tooltip);
  markAsItemIcon(img);

  if (onClick === undefined) {
    const span = createElement("span", className, img);
    span.title = tooltip ?? "";
    return span;
  }

  const button = createElement("button", className, img);
  button.type = "button";
  button.title = tooltip ?? "";
  return button;
}
