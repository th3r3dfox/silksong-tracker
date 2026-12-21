import { includes } from "complete-common";
import { createElement, lazyHTMLElement } from "../app/elements.ts";
import { getWorldMap } from "../app/page-elements.ts";
import type { WorldMap } from "../asset-paths.ts";
import { getWorldMapSrc, WORLD_MAP_NAMES, WORLD_MAPS } from "../asset-paths.ts";

const getMapActSelector = lazyHTMLElement("map-act-select", HTMLSelectElement);

export function initMapSelector(): void {
  for (const name of WORLD_MAP_NAMES) {
    const option = createElement("option", "", WORLD_MAPS[name].label);
    option.value = name;
    getMapActSelector().append(option);
  }

  getMapActSelector().addEventListener("change", showSelectedMap);
  showSelectedMap();
}

export function getSelectedMap(): WorldMap {
  const { value } = getMapActSelector();
  if (!includes(WORLD_MAP_NAMES, value)) {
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
