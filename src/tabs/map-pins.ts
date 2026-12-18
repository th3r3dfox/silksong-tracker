import { isObtainedIn, matchesMode } from "../analysis/category.ts";
import { ALL_ITEMS } from "../analysis/items.ts";
import {
  getAssetSrc,
  getItemMapSrc,
  resolveMapImageSrc,
} from "../asset-paths.ts";
import { showItemModal } from "../components/item-modal.ts";
import { createMapPin } from "../components/map-pin.ts";
import {
  createElement,
  getHTMLElement,
  getHTMLElementOfType,
  worldMap,
} from "../elements.ts";
import { onProgressChanged } from "../events.ts";
import { getActiveAnalysis } from "../manual-marks.ts";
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

function renderWorldMapPins() {
  mapPinsOverlay.replaceChildren();

  const currentSrc = worldMap.getAttribute("src") ?? "";
  const currentResolved = resolveMapImageSrc(currentSrc);
  const searchTerm = mapSearch.value.trim().toLowerCase();

  const activeFilters = new Set(
    categoryFilters
      .filter((input) => input.checked)
      .map((input) => input.value),
  );

  const analysis = getActiveAnalysis();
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
      || getItemMapSrc(item.mapViewer) !== currentResolved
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
  onProgressChanged(renderWorldMapPins);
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

  const setMapFromSelect = () => {
    worldMap.src = resolveMapImageSrc(mapActSelector.value);
    const selectedLabel = mapActSelector.selectedOptions[0]?.text.trim() ?? "";
    worldMap.alt = `Map of Pharloom - ${selectedLabel}`;
  };

  mapActSelector.addEventListener("change", setMapFromSelect);

  // The pins depend on which map image is shown.
  worldMap.addEventListener("load", renderWorldMapPins);

  if (worldMap.complete) {
    renderWorldMapPins();
  } else {
    setMapFromSelect();
  }
}
