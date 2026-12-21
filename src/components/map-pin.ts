import { createImage } from "../app/elements.ts";
import type { MapPosition } from "../types/Item.ts";
import { markAsItemIcon } from "./icon-fallback.ts";

/** Creates a pin placed at the item's position on its map. */
export function createMapPin(
  mapViewer: MapPosition,
  iconSrc: string,
  className: string,
): HTMLImageElement {
  const pin = createImage(iconSrc, className);
  markAsItemIcon(pin);
  pin.style.left = `${mapViewer.x * 100}%`;
  pin.style.top = `${mapViewer.y * 100}%`;
  return pin;
}
