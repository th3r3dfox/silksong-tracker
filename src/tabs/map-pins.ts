import { isObtainedIn } from "../analysis/category.ts";
import { ALL_ITEMS } from "../analysis/items.ts";
import {
  getItemMapSrc,
  resolveIconSrc,
  resolveMapImageSrc,
} from "../asset-paths.ts";
import { showItemModal } from "../components/item-modal.ts";
import { getActiveAnalysis } from "../components/manual-mode.ts";
import {
  getHTMLElement,
  getHTMLElementOfType,
  getHTMLInputElement,
  worldMap,
} from "../elements.ts";
import { onProgressChanged } from "../events.ts";

const showAllMapFilters = getHTMLElement("show-all-filters");
const hideAllMapFilters = getHTMLElement("hide-all-filters");
const mapFilters = getHTMLElement("map-filters");
const mapSearchCount = getHTMLElement("map-search-count");
const mapSearch = getHTMLInputElement("map-search");
const mapPinsOverlay = getHTMLElement("mapPinsOverlay");
const mapActSelector = getHTMLElementOfType(
  "map-act-select",
  HTMLSelectElement,
);

/** The checkbox of each map category, whose value is the category. */
let categoryFilters: readonly HTMLInputElement[] = [];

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
      typeof item.mapCategory !== "string"
      || !activeFilters.has(item.mapCategory)
    ) {
      continue;
    }

    if (searchTerm !== "" && !fuzzyMatch(item.label, searchTerm)) {
      continue;
    }

    if (!item.mapViewer) {
      continue;
    }

    const itemMapResolved = getItemMapSrc(item.mapViewer);
    if (itemMapResolved !== currentResolved) {
      continue;
    }

    const pinSrc = resolveIconSrc(item.icon);
    if (pinSrc === "") {
      continue;
    }

    matchCount++;

    const pin = document.createElement("img");
    pin.className = "map-pin";
    pin.src = pinSrc;
    pin.alt = "";
    pin.draggable = false;
    pin.style.left = `${item.mapViewer.x * 100}%`;
    pin.style.top = `${item.mapViewer.y * 100}%`;

    if (isObtainedIn(analysis, item)) {
      pin.classList.add("obtained");
    }

    pin.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      showItemModal(item);
    });

    mapPinsOverlay.append(pin);
  }

  mapSearchCount.textContent =
    searchTerm === ""
      ? ""
      : `${matchCount} result${matchCount === 1 ? "" : "s"}`;
}

function formatLabel(slug: string): string {
  return slug
    .split("-")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

function fuzzyMatch(text: string, pattern: string): boolean {
  if (pattern === "") {
    return true;
  }
  const t = text.toLowerCase();
  const p = pattern.toLowerCase();

  // Always prefer substring match first.
  if (t.includes(p)) {
    return true;
  }

  // Only allow fuzzy for patterns of 3+ chars to avoid noise.
  if (p.length < 3) {
    return false;
  }

  let pi = 0;
  let firstMatch = -1;
  let lastMatch = -1;
  for (let ti = 0; ti < t.length && pi < p.length; ti++) {
    if (t[ti] !== p[pi]) {
      continue;
    }

    if (firstMatch === -1) {
      firstMatch = ti;
    }
    lastMatch = ti;
    pi++;
  }
  if (pi < p.length) {
    return false;
  }

  const spanRatio = (lastMatch - firstMatch + 1) / t.length;
  return spanRatio < 0.5;
}

function generateFilterCheckboxes(): readonly HTMLInputElement[] {
  mapFilters.replaceChildren();

  const uniqueCategories = new Set<string>();

  for (const item of ALL_ITEMS) {
    if (
      typeof item.mapCategory === "string"
      && item.mapCategory.trim() !== ""
    ) {
      uniqueCategories.add(item.mapCategory);
    }
  }

  return [...uniqueCategories].map((category) => {
    const label = document.createElement("label");
    label.className = "filter-item";

    const input = document.createElement("input");
    input.type = "checkbox";
    input.value = category;
    input.checked = true;

    const span = document.createElement("span");
    span.textContent = formatLabel(category);

    label.append(input, span);
    mapFilters.append(label);
    return input;
  });
}

export function initWorldMapPins(): void {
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
