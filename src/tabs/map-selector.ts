import { includes } from "complete-common";
import { createElement, lazyHTMLElement } from "../app/elements.ts";
import { getWorldMap } from "../app/page-elements.ts";
import type { WorldMap } from "../asset-paths.ts";
import { getWorldMapSrc, WORLD_MAPS } from "../asset-paths.ts";

/**
 * The maps to choose from, starting with the one that is shown first. The Undersea map is left out
 * until the items of its areas have a position, since it would look like there is nothing there.
 */
const SELECTABLE_MAPS = [
  "act3",
  "rooms",
] as const satisfies readonly WorldMap[];

const getMapSelector = lazyHTMLElement("map-select", HTMLSelectElement);

export function initMapSelector(): void {
  const mapSelector = getMapSelector();
  for (const name of SELECTABLE_MAPS) {
    const option = createElement("option", "", WORLD_MAPS[name].label);
    option.value = name;
    mapSelector.append(option);
  }

  mapSelector.addEventListener("change", showSelectedMap);
  showSelectedMap();
}

export function getSelectedMap(): WorldMap {
  const { value } = getMapSelector();
  if (!includes(SELECTABLE_MAPS, value)) {
    throw new Error(`The selected map was not valid: ${value}`);
  }

  return value;
}

function showSelectedMap() {
  const selectedMap = getSelectedMap();
  const worldMap = getWorldMap();
  worldMap.src = getWorldMapSrc(selectedMap);
  worldMap.alt = `Map of Pharloom - ${WORLD_MAPS[selectedMap].label}`;
}
