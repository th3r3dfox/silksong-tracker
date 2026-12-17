import { isObtainedIn } from "../analysis/category.ts";
import { collectAllItems } from "../analysis/items.ts";
import { resolveIconSrc, resolveMapImageSrc } from "../asset-paths.ts";
import { showItemModal } from "../components/item-modal.ts";
import { getActiveAnalysis } from "../components/manual-mode.ts";
import {
  hideAllMapFilters,
  mapActSelector,
  mapFilters,
  mapPinsOverlay,
  mapSearch,
  mapSearchCount,
  showAllMapFilters,
  worldMap,
} from "../elements.ts";
import { onProgressChanged } from "../progress-events.ts";

let mapListenerRegistered = false;

function initWorldMapListeners() {
  if (mapListenerRegistered) {
    return;
  }
  mapListenerRegistered = true;

  onProgressChanged(renderWorldMapPins);
}

function renderWorldMapPins() {
  mapPinsOverlay.innerHTML = "";

  const currentSrc = worldMap.getAttribute("src") ?? "";
  const currentResolved = resolveMapImageSrc(currentSrc);
  const searchTerm = mapSearch.value.trim().toLowerCase();

  const items = collectAllItems();
  const activeFilters = new Set<string>();

  // eslint-disable-next-line unicorn/prefer-spread
  const nodes = Array.from(
    mapFilters.querySelectorAll<HTMLInputElement>("input:checked"),
  );

  for (const el of nodes) {
    const val = el.dataset["category"];
    if (typeof val === "string") {
      activeFilters.add(val);
    }
  }

  let matchCount = 0;

  for (const item of items) {
    if (
      item.showOnMap !== true
      || typeof item.mapCategory !== "string"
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

    const itemMapResolved = resolveMapImageSrc(item.mapViewer.src);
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

    if (isObtainedIn(getActiveAnalysis(), item)) {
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
    if (t[ti] === p[pi]) {
      if (firstMatch === -1) {
        firstMatch = ti;
      }
      lastMatch = ti;
      pi++;
    }
  }
  if (pi < p.length) {
    return false;
  }

  const spanRatio = (lastMatch - firstMatch + 1) / t.length;
  return spanRatio < 0.5;
}

function generateFilterCheckboxes() {
  mapFilters.innerHTML = "";

  const allItems = collectAllItems();
  const uniqueCategories = new Set<string>();

  for (const item of allItems) {
    if (
      typeof item.mapCategory === "string"
      && item.mapCategory.trim() !== ""
    ) {
      uniqueCategories.add(item.mapCategory);
    }
  }

  const categoriesList = [...uniqueCategories];

  for (const category of categoriesList) {
    const label = document.createElement("label");
    label.className = "filter-item";

    const input = document.createElement("input");
    input.type = "checkbox";
    input.dataset["category"] = category;
    input.checked = true;

    const span = document.createElement("span");
    span.textContent = formatLabel(category);

    label.append(input, span);
    mapFilters.append(label);
  }
}
export function initWorldMapPins(): void {
  initWorldMapListeners();
  generateFilterCheckboxes();

  mapSearch.addEventListener("input", renderWorldMapPins);

  // eslint-disable-next-line unicorn/prefer-spread
  const categoryFilters = Array.from(
    mapFilters.querySelectorAll<HTMLInputElement>("input"),
  );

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
    const value = mapActSelector.value.trim();
    worldMap.src =
      value.startsWith("http") || value.startsWith("/")
        ? value
        : resolveMapImageSrc(value);
    worldMap.alt = `Pharloom Map - Act ${mapActSelector.selectedIndex === 0 ? "2" : "3"}`;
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
