import type { SaveAnalysis } from "../analysis/analyze-save.ts";
import { isObtainedIn, matchesMode } from "../analysis/analyze-save.ts";
import { matchesDLCs } from "../analysis/dlcs.ts";
import { UNIQUE_ITEMS } from "../analysis/items.ts";
import { getActiveAnalysis } from "../app/active-analysis.ts";
import { createElement, lazyHTMLElement } from "../app/elements.ts";
import { getWorldMap } from "../app/page-elements.ts";
import type { WorldMap } from "../asset-paths.ts";
import { getAssetSrc, getPositionMap } from "../asset-paths.ts";
import { getDLCFilter } from "../components/dlc-dropdown.ts";
import { showItemModal } from "../components/item-modal.ts";
import { createMapPin } from "../components/map-pin.ts";
import { formatSlug, fuzzyMatch } from "../strings.ts";
import type { DLC } from "../types/DLC.ts";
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

/** The progress, the DLCs and the map that the current pins were rendered for. */
let renderedFor:
  | {
      readonly analysis: SaveAnalysis | undefined;
      readonly dlcs: readonly DLC[];
      readonly map: WorldMap;
    }
  | undefined;

/** Renders the pins again if the progress, the DLCs or the map changed since the last time. */
export function updateWorldMapPins(): void {
  if (
    renderedFor === undefined
    || renderedFor.analysis !== getActiveAnalysis()
    || renderedFor.dlcs !== getDLCFilter()
    || renderedFor.map !== getSelectedMap()
  ) {
    renderWorldMapPins();
  }
}

function renderWorldMapPins() {
  const searchTerm = getMapSearch().value.trim();

  const activeFilters = new Set(
    categoryFilters
      .filter((input) => input.checked)
      .map((input) => input.value),
  );

  const analysis = getActiveAnalysis();
  const dlcs = getDLCFilter();
  const selectedMap = getSelectedMap();
  renderedFor = {
    analysis,
    dlcs,
    map: selectedMap,
  };
  const pins: HTMLImageElement[] = [];

  for (const item of UNIQUE_ITEMS) {
    if (
      item.mapViewer === undefined
      || getPositionMap(item.mapViewer) !== selectedMap
      || item.mapCategory === undefined
      || !activeFilters.has(item.mapCategory)
      || !matchesMode(analysis, item)
      || !matchesDLCs(item, dlcs)
      || (searchTerm !== "" && !fuzzyMatch(item.label, searchTerm))
    ) {
      continue;
    }

    const pin = createMapPin(item.mapViewer, getAssetSrc(item.icon), "map-pin");
    pin.classList.toggle("obtained", isObtainedIn(analysis, item));
    pinItems.set(pin, item);
    pins.push(pin);
  }

  getMapPinsOverlay().replaceChildren(...pins);
  const matchCount = pins.length;

  getMapSearchCount().textContent =
    searchTerm === ""
      ? ""
      : `${matchCount} result${matchCount === 1 ? "" : "s"}`;
}

function generateFilterCheckboxes(): readonly HTMLInputElement[] {
  const uniqueCategories = new Set<string>();
  for (const item of UNIQUE_ITEMS) {
    if (item.mapCategory !== undefined) {
      uniqueCategories.add(item.mapCategory);
    }
  }

  const inputs = [...uniqueCategories].map((category) => {
    const input = createElement("input", "");
    input.type = "checkbox";
    input.value = category;
    input.checked = true;
    return input;
  });
  getMapFilters().replaceChildren(
    ...inputs.map((input) =>
      createElement(
        "label",
        "filter-item",
        input,
        createElement("span", "", formatSlug(input.value)),
      ),
    ),
  );
  return inputs;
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
