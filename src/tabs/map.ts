import { clamp } from "complete-common";
import { lazyHTMLElement, whenImageLoaded } from "../app/elements.ts";
import { getWorldMap } from "../app/page-elements.ts";
import type { PanZoomView } from "../components/pan-zoom.ts";
import { attachPanZoom } from "../components/pan-zoom.ts";
import { initWorldMapPins, updateWorldMapPins } from "./map-pins.ts";
import { initMapSelector } from "./map-selector.ts";

const getShowMapFiltersButton = lazyHTMLElement("toggle-map-filters-collapsed");
const getHideMapFiltersButton = lazyHTMLElement("toggle-map-filters");
const getMapSidebar = lazyHTMLElement("map-sidebar");
const getMapWrapper = lazyHTMLElement("map-wrapper");
const getWorldMapStage = lazyHTMLElement("world-map-stage");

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
  const mapWrapper = getMapWrapper();
  return mapWrapper.clientWidth === 0 || getWorldMap().naturalWidth === 0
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

  const worldMap = getWorldMap();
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
  const mapWrapper = getMapWrapper();
  const worldMap = getWorldMap();
  let minScale = 1;

  const view = attachPanZoom(mapWrapper, getWorldMapStage(), {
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

  // Only the first map is fitted, so that switching maps keeps the user's position.
  whenImageLoaded(worldMap, fitToScreen);

  return view;
}

export function initMapTab(): void {
  initWorldMapPins();
  initMapSelector();
  getHideMapFiltersButton().addEventListener("click", closeFilters);
  getShowMapFiltersButton().addEventListener("click", openFilters);
}

function openFilters() {
  getMapSidebar().classList.remove("collapsed");
}

function closeFilters() {
  getMapSidebar().classList.add("collapsed");
}
