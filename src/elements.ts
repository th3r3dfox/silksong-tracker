import { assertIs, assertNotNull } from "complete-common";

/** Helper function to get an HTML element and throw an error if it does not exist. */
export function getHTMLElement(id: string): HTMLElement {
  const element = document.querySelector(`#${id}`);
  assertNotNull(element, `Failed to get HTML element with id: ${id}`);
  assertIs(
    element,
    HTMLElement,
    `The element with an id of "${id}" is not an HTML element.`,
  );
  return element;
}

/**
 * Helper function to get an HTML input element and throw an error if it does not exist or if it is
 * not an input element.
 */
export function getHTMLInputElement(id: string): HTMLInputElement {
  const element = getHTMLElement(id);
  assertIs(
    element,
    HTMLInputElement,
    `The element with an id of "${id}" is not an input element.`,
  );
  return element;
}

/**
 * Helper function to get an HTML element of a specific type and throw an error if it is not one.
 */
function getHTMLElementOfType<T extends HTMLElement>(
  id: string,
  type: new () => T,
): T {
  const element = getHTMLElement(id);
  assertIs(
    element,
    type,
    `The element with an id of "${id}" is not a ${type.name}.`,
  );
  return element;
}

export function getHTMLElements(
  parentElement: Document | Element,
  selector: string,
): readonly Element[] {
  const nodeListOfElement = parentElement.querySelectorAll(selector);

  // The spread operator does not convert to an array.
  // eslint-disable-next-line unicorn/prefer-spread
  return Array.from(nodeListOfElement);
}

export const allProgressGrid = getHTMLElement("allprogress-grid");
export const closeInfoModal = getHTMLElement("closeInfoModal");
export const closeUploadModal = getHTMLElement("closeUploadModal");
export const completionValue = getHTMLElement("completionValue");
export const dropzone = getHTMLElement("dropzone");
export const fileInput = getHTMLInputElement("fileInput");
export const infoOverlay = getHTMLElement("info-overlay");
export const infoContent = getHTMLElement("info-content");
export const modeBanner = getHTMLElement("modeBanner");
export const playtimeValue = getHTMLElement("playtimeValue");
export const rosariesValue = getHTMLElement("rosariesValue");
export const shardsValue = getHTMLElement("shardsValue");
export const tocList = getHTMLElement("toc-list");
export const uploadOverlay = getHTMLElement("uploadOverlay");
export const mapActSelector = getHTMLElementOfType(
  "map-act-select",
  HTMLSelectElement,
);
export const areaFilter = getHTMLElementOfType(
  "area-filter",
  HTMLSelectElement,
);
export const worldMap = getHTMLElementOfType("worldMap", HTMLImageElement);
export const worldMapStage = getHTMLElement("worldMapStage");
export const mapWrapper = getHTMLElement("map-wrapper");
export const mapPinsOverlay = getHTMLElement("mapPinsOverlay");
export const mapSearch = getHTMLInputElement("map-search");
export const mapSearchCount = getHTMLElement("map-search-count");
export const mapFilters = getHTMLElement("map-filters");
export const mapFiltersBody = getHTMLElement("map-filters-body");
export const mapSidebar = getHTMLElement("map-sidebar");
export const hideAllMapFilters = getHTMLElement("hide-all-filters");
export const showAllMapFilters = getHTMLElement("show-all-filters");
export const hideMapFiltersButton = getHTMLElement("toggle-map-filters");
export const showMapFiltersButton = getHTMLElement(
  "toggle-map-filters-collapsed",
);
export const logoLink = getHTMLElement("logo-link");
export const clearDataBtn = getHTMLElementOfType(
  "clearDataBtn",
  HTMLButtonElement,
);
