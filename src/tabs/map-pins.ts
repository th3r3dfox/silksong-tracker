import { includes } from "complete-common";
import type { SaveAnalysis } from "../analysis/analyze-save.ts";
import { isObtainedIn, matchesMode } from "../analysis/category.ts";
import { ALL_ITEMS } from "../analysis/items.ts";
import {
  createElement,
  getHTMLElement,
  getHTMLElementOfType,
} from "../app/elements.ts";
import { getActiveAnalysis } from "../app/manual-marks.ts";
import { worldMap } from "../app/page-elements.ts";
import {
  getAssetSrc,
  getItemMap,
  getWorldMapSrc,
  WORLD_MAP_NAMES,
  WORLD_MAPS,
} from "../asset-paths.ts";
import { showItemModal } from "../components/item-modal.ts";
import { createMapPin } from "../components/map-pin.ts";
import { formatSlug, fuzzyMatch } from "../strings.ts";
import type { Item } from "../types/Item.ts";

const showAllMapFilters = getHTMLElement("show-all-filters");
const hideAllMapFilters = getHTMLElement("hide-all-filters");
const mapFilters = getHTMLElement("map-filters");
const mapSearchCount = getHTMLElement("map-search-count");
const mapSearch = getHTMLElementOfType("map-search", HTMLInputElement);
const mapPinsOverlay = getHTMLElement("map-pins-overlay");
const mapActSelector = getHTMLElementOfType(
  "map-act-select",
  HTMLSelectElement,
);

/** The checkbox of each map category, whose value is the category. */
let categoryFilters: readonly HTMLInputElement[] = [];

const pinItems = new WeakMap<Element, Item>();

/** The name of the selected map. */
let currentMap = "";

/** The progress and the map that the current pins were rendered for. */
let renderedFor:
  | { readonly analysis: SaveAnalysis | undefined; readonly map: string }
  | undefined;

/** Renders the pins again if the progress or the map changed since the last time. */
export function updateWorldMapPins(): void {
  if (
    renderedFor === undefined
    || renderedFor.analysis !== getActiveAnalysis()
    || renderedFor.map !== currentMap
  ) {
    renderWorldMapPins();
  }
}

function renderWorldMapPins() {
  mapPinsOverlay.replaceChildren();

  const searchTerm = mapSearch.value.trim().toLowerCase();

  const activeFilters = new Set(
    categoryFilters
      .filter((input) => input.checked)
      .map((input) => input.value),
  );

  const analysis = getActiveAnalysis();
  renderedFor = {
    analysis,
    map: currentMap,
  };
  let matchCount = 0;

  for (const item of ALL_ITEMS) {
    if (
      item.mapCategory === undefined
      || !activeFilters.has(item.mapCategory)
      || !matchesMode(analysis, item)
    ) {
      continue;
    }

    if (searchTerm !== "" && !fuzzyMatch(item.label, searchTerm)) {
      continue;
    }

    if (
      item.mapViewer === undefined
      || getItemMap(item.mapViewer) !== currentMap
    ) {
      continue;
    }

    matchCount++;

    const pin = createMapPin(item.mapViewer, getAssetSrc(item.icon), "map-pin");

    if (isObtainedIn(analysis, item)) {
      pin.classList.add("obtained");
    }

    pinItems.set(pin, item);
    mapPinsOverlay.append(pin);
  }

  mapSearchCount.textContent =
    searchTerm === ""
      ? ""
      : `${matchCount} result${matchCount === 1 ? "" : "s"}`;
}

function generateFilterCheckboxes(): readonly HTMLInputElement[] {
  mapFilters.replaceChildren();

  const uniqueCategories = new Set<string>();

  for (const item of ALL_ITEMS) {
    if (item.mapCategory !== undefined) {
      uniqueCategories.add(item.mapCategory);
    }
  }

  return [...uniqueCategories].map((category) => {
    const input = createElement("input", "");
    input.type = "checkbox";
    input.value = category;
    input.checked = true;

    const text = createElement("span", "", formatSlug(category));
    mapFilters.append(createElement("label", "filter-item", input, text));
    return input;
  });
}

function onPinClick(event: MouseEvent) {
  const item =
    event.target instanceof Element ? pinItems.get(event.target) : undefined;
  if (item === undefined) {
    return;
  }

  event.preventDefault();
  event.stopPropagation();
  showItemModal(item);
}

export function initWorldMapPins(): void {
  mapPinsOverlay.addEventListener("click", onPinClick);
  categoryFilters = generateFilterCheckboxes();

  mapSearch.addEventListener("input", renderWorldMapPins);

  for (const input of categoryFilters) {
    input.addEventListener("change", renderWorldMapPins);
  }

  const setAllFilters = (checked: boolean) => {
    for (const categoryFilter of categoryFilters) {
      categoryFilter.checked = checked;
    }
    renderWorldMapPins();
  };
  hideAllMapFilters.addEventListener("click", () => {
    setAllFilters(false);
  });
  showAllMapFilters.addEventListener("click", () => {
    setAllFilters(true);
  });

  // The pins depend on which map image is shown.
  worldMap.addEventListener("load", updateWorldMapPins);

  for (const name of WORLD_MAP_NAMES) {
    const option = createElement("option", "", WORLD_MAPS[name].label);
    option.value = name;
    mapActSelector.append(option);
  }
  mapActSelector.addEventListener("change", showSelectedMap);
  showSelectedMap();
}

function showSelectedMap() {
  const { value } = mapActSelector;
  if (!includes(WORLD_MAP_NAMES, value)) {
    throw new Error(`The selected map was not valid: ${value}`);
  }

  currentMap = value;
  worldMap.src = getWorldMapSrc(value);
  worldMap.alt = `Map of Pharloom - ${WORLD_MAPS[value].label}`;
}
