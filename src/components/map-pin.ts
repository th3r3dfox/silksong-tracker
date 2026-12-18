import type { Item } from "../types/Item.ts";
import { createElement } from "../utils.ts";

/** Creates an image that cannot be dragged, such as a map or the icon of a pin. */
export function createImage(
  src: string,
  className: string,
  alt = "",
): HTMLImageElement {
  const img = createElement("img", className);
  img.src = src;
  img.alt = alt;
  img.draggable = false;
  return img;
}

/** Creates a pin placed at the item's position on its map. */
export function createMapPin(
  mapViewer: NonNullable<Item["mapViewer"]>,
  iconSrc: string,
  className: string,
): HTMLImageElement {
  const pin = createImage(iconSrc, className);
  pin.style.left = `${mapViewer.x * 100}%`;
  pin.style.top = `${mapViewer.y * 100}%`;
  return pin;
}
