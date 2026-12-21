import type { SaveAnalysis } from "../analysis/analyze-save.ts";
import { isObtainedIn, matchesMode } from "../analysis/analyze-save.ts";
import { UNIQUE_ITEMS } from "../analysis/items.ts";
import { getActiveAnalysis } from "../app/active-analysis.ts";
import { createElement, lazyHTMLElement } from "../app/elements.ts";
import { getWorldMap } from "../app/page-elements.ts";
import type { WorldMap } from "../asset-paths.ts";
import { getAssetSrc, getPositionMap } from "../asset-paths.ts";
import { showItemModal } from "../components/item-modal.ts";
import { createMapPin } from "../components/map-pin.ts";
import { formatSlug, fuzzyMatch } from "../strings.ts";
import type { Item } from "../types/Item.ts";
import { getSelectedMap } from "./map-selector.ts";

const getShowAllMapFilters = lazyHTMLElement("show-all-filters");
const getHideAllMapFilters = lazyHTMLElement("hide-all-filters");
const getMapFilters = lazyHTMLElement("map-filters");
const getMapSearchCount = lazyHTMLElement("map-search-count");
const getMapSearch = lazyHTMLElement("map-search", HTMLInputElement);
const getMapPinsOverlay = lazyHTMLElement("map-pins-overlay");

/** The checkbox of each map category, whose value is the category. */
let categoryFilters: readonly HTMLInputElement[] = [];

const pinItems = new WeakMap<Element, Item>();

/** The progress and the map that the current pins were rendered for. */
let renderedFor:
  | { readonly analysis: SaveAnalysis | undefined; readonly map: WorldMap }
  | undefined;

/** Renders the pins again if the progress or the map changed since the last time. */
export function updateWorldMapPins(): void {
  if (
    renderedFor === undefined
    || renderedFor.analysis !== getActiveAnalysis()
    || renderedFor.map !== getSelectedMap()
  ) {
    renderWorldMapPins();
  }
}

function renderWorldMapPins() {
  getMapPinsOverlay().replaceChildren();

  const searchTerm = getMapSearch().value.trim();

  const activeFilters = new Set(
    categoryFilters
      .filter((input) => input.checked)
      .map((input) => input.value),
  );

  const analysis = getActiveAnalysis();
  const selectedMap = getSelectedMap();
  renderedFor = {
    analysis,
    map: selectedMap,
  };
  let matchCount = 0;

  for (const item of UNIQUE_ITEMS) {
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
      || getPositionMap(item.mapViewer) !== selectedMap
    ) {
      continue;
    }

    matchCount++;

    const pin = createMapPin(item.mapViewer, getAssetSrc(item.icon), "map-pin");

    if (isObtainedIn(analysis, item)) {
      pin.classList.add("obtained");
    }

    pinItems.set(pin, item);
    getMapPinsOverlay().append(pin);
  }

  getMapSearchCount().textContent =
    searchTerm === ""
      ? ""
      : `${matchCount} result${matchCount === 1 ? "" : "s"}`;
}

function generateFilterCheckboxes(): readonly HTMLInputElement[] {
  getMapFilters().replaceChildren();

  const uniqueCategories = new Set<string>();

  for (const item of UNIQUE_ITEMS) {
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
    getMapFilters().append(createElement("label", "filter-item", input, text));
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
  getMapPinsOverlay().addEventListener("click", onPinClick);
  categoryFilters = generateFilterCheckboxes();

  getMapSearch().addEventListener("input", renderWorldMapPins);

  for (const input of categoryFilters) {
    input.addEventListener("change", renderWorldMapPins);
  }

  const setAllFilters = (checked: boolean) => {
    for (const categoryFilter of categoryFilters) {
      categoryFilter.checked = checked;
    }
    renderWorldMapPins();
  };
  getHideAllMapFilters().addEventListener("click", () => {
    setAllFilters(false);
  });
  getShowAllMapFilters().addEventListener("click", () => {
    setAllFilters(true);
  });

  // The pins depend on which map image is shown.
  getWorldMap().addEventListener("load", updateWorldMapPins);
}
