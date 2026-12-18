import type { PanZoomView } from "../components/pan-zoom.ts";
import { attachPanZoom } from "../components/pan-zoom.ts";
import { getHTMLElement, worldMap } from "../elements.ts";
import { initWorldMapPins } from "./map-pins.ts";

const showMapFiltersButton = getHTMLElement("toggle-map-filters-collapsed");
const hideMapFiltersButton = getHTMLElement("toggle-map-filters");
const mapSidebar = getHTMLElement("map-sidebar");
const mapFiltersBody = getHTMLElement("map-filters-body");
const mapWrapper = getHTMLElement("map-wrapper");
const worldMapStage = getHTMLElement("worldMapStage");

const MAX_SCALE = 6;

/** The world map fills this much of the viewport when fitted. */
const FIT_RATIO = 0.9;

/** Created on the first render, so the position is kept when the user switches tabs. */
let mapView: PanZoomView | undefined;

/**
 * The map is measured when it is fitted, so it waits until the newly shown tab has been laid out.
 */
export function updateTabMap(): void {
  requestAnimationFrame(() => {
    requestAnimationFrame(renderMap);
  });
}

function renderMap() {
  if (mapView !== undefined) {
    mapView.apply();
    return;
  }

  const img = worldMap;
  const stage = worldMapStage;
  const wrapper = mapWrapper;

  let minScale = 1;

  /** Undefined while the map or the tab is not laid out. */
  const getWrapperSize = () =>
    wrapper.clientWidth === 0 || img.naturalWidth === 0
      ? undefined
      : {
          height: wrapper.clientHeight,
          width: wrapper.clientWidth,
        };

  const view = attachPanZoom(wrapper, stage, {
    maxScale: MAX_SCALE,
    getMinScale: () => minScale,
    constrain: (current) => {
      const size = getWrapperSize();
      if (size === undefined) {
        return;
      }

      // Keep the map from being dragged out of view.
      const limitX = Math.max(
        0,
        (img.naturalWidth * current.scale) / 2 - size.width / 2,
      );
      const limitY = Math.max(
        0,
        (img.naturalHeight * current.scale) / 2 - size.height / 2,
      );
      current.x = Math.max(-limitX, Math.min(limitX, current.x));
      current.y = Math.max(-limitY, Math.min(limitY, current.y));
    },
    ignoreSelector: ".map-pin",
  });
  mapView = view;

  const fitToScreen = () => {
    const size = getWrapperSize();
    if (size === undefined) {
      return;
    }

    minScale =
      Math.min(size.width / img.naturalWidth, size.height / img.naturalHeight)
      * FIT_RATIO;
    view.scale = minScale;
    view.x = 0;
    view.y = 0;
    view.apply();
  };

  // Hiding the tab shrinks the wrapper to 0, so only refit when it comes back at a new size;
  // otherwise switching tabs would throw away the user's position.
  let lastWidth = wrapper.clientWidth;
  let lastHeight = wrapper.clientHeight;
  const observer = new ResizeObserver(() => {
    const width = wrapper.clientWidth;
    const height = wrapper.clientHeight;
    if (width === 0 || (width === lastWidth && height === lastHeight)) {
      return;
    }
    lastWidth = width;
    lastHeight = height;
    fitToScreen();
  });
  observer.observe(wrapper);

  if (img.complete) {
    fitToScreen();
  } else {
    img.addEventListener("load", () => {
      fitToScreen();
    });
  }
}

export function initMapTab(): void {
  initWorldMapPins();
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
