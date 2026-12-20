import { clamp } from "complete-common";
import { getHTMLElement } from "../app/elements.ts";
import { worldMap } from "../app/page-elements.ts";
import type { PanZoomView } from "../components/pan-zoom.ts";
import { attachPanZoom } from "../components/pan-zoom.ts";
import { initWorldMapPins, updateWorldMapPins } from "./map-pins.ts";
import { initMapSelector } from "./map-selector.ts";

const showMapFiltersButton = getHTMLElement("toggle-map-filters-collapsed");
const hideMapFiltersButton = getHTMLElement("toggle-map-filters");
const mapSidebar = getHTMLElement("map-sidebar");
const mapFiltersBody = getHTMLElement("map-filters-body");
const mapWrapper = getHTMLElement("map-wrapper");
const worldMapStage = getHTMLElement("world-map-stage");

/** The world map fills this much of the viewport when fitted. */
const FIT_RATIO = 0.9;

/** Created on the first render, so the position is kept when the user switches tabs. */
let mapView: PanZoomView | undefined;

export function updateTabMap(): void {
  updateWorldMapPins();

  // The map is measured when it is fitted, so wait until the newly shown tab has been laid out.
  requestAnimationFrame(() => {
    requestAnimationFrame(renderMap);
  });
}

function renderMap() {
  if (mapView === undefined) {
    mapView = createMapView();
  } else {
    mapView.apply();
  }
}

/** Undefined while the map or the tab is not laid out. */
function getWrapperSize() {
  return mapWrapper.clientWidth === 0 || worldMap.naturalWidth === 0
    ? undefined
    : {
        height: mapWrapper.clientHeight,
        width: mapWrapper.clientWidth,
      };
}

/** Keeps the map from being dragged out of view. */
function constrainToWrapper(view: PanZoomView) {
  const size = getWrapperSize();
  if (size === undefined) {
    return;
  }

  const limitX = Math.max(
    0,
    (worldMap.naturalWidth * view.scale) / 2 - size.width / 2,
  );
  const limitY = Math.max(
    0,
    (worldMap.naturalHeight * view.scale) / 2 - size.height / 2,
  );
  view.x = clamp(view.x, -limitX, limitX);
  view.y = clamp(view.y, -limitY, limitY);
}

/**
 * Lets the user move the map, and fits it to the screen now and whenever the wrapper is resized.
 */
function createMapView(): PanZoomView {
  let minScale = 1;

  const view = attachPanZoom(mapWrapper, worldMapStage, {
    getMinScale: () => minScale,
    constrain: constrainToWrapper,
    ignoreSelector: ".map-pin",
  });

  const fitToScreen = () => {
    const size = getWrapperSize();
    if (size === undefined) {
      return;
    }

    minScale =
      Math.min(
        size.width / worldMap.naturalWidth,
        size.height / worldMap.naturalHeight,
      ) * FIT_RATIO;
    view.scale = minScale;
    view.x = 0;
    view.y = 0;
    view.apply();
  };

  // Hiding the tab shrinks the wrapper to 0, so only refit when it comes back at a new size;
  // otherwise switching tabs would throw away the user's position.
  let lastWidth = mapWrapper.clientWidth;
  let lastHeight = mapWrapper.clientHeight;
  const observer = new ResizeObserver(() => {
    const width = mapWrapper.clientWidth;
    const height = mapWrapper.clientHeight;
    if (width === 0 || (width === lastWidth && height === lastHeight)) {
      return;
    }
    lastWidth = width;
    lastHeight = height;
    fitToScreen();
  });
  observer.observe(mapWrapper);

  if (worldMap.complete) {
    fitToScreen();
  } else {
    // Only the first map is fitted, so that switching maps keeps the user's position.
    worldMap.addEventListener("load", fitToScreen, { once: true });
  }

  return view;
}

export function initMapTab(): void {
  initWorldMapPins();
  initMapSelector();
  hideMapFiltersButton.addEventListener("click", closeFilters);
  showMapFiltersButton.addEventListener("click", openFilters);
}

function openFilters() {
  mapFiltersBody.classList.add("open");
  mapSidebar.classList.remove("collapsed");
}

function closeFilters() {
  mapFiltersBody.classList.remove("open");
  mapSidebar.classList.add("collapsed");
}
