import type { PanZoomView } from "../components/pan-zoom.ts";
import { attachPanZoom } from "../components/pan-zoom.ts";
import { getHTMLElement, worldMap } from "../elements.ts";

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

export function updateTabMap(): void {
  if (mapView !== undefined) {
    mapView.apply();
    return;
  }

  const img = worldMap;
  const stage = worldMapStage;
  const wrapper = mapWrapper;

  img.draggable = false;
  img.style.userSelect = "none";

  let minScale = 1;

  const view = attachPanZoom(wrapper, stage, {
    maxScale: MAX_SCALE,
    getMinScale: () => minScale,
    constrain: (current) => {
      const wrapperW = wrapper.clientWidth;
      if (wrapperW === 0 || img.naturalWidth === 0) {
        return;
      }
      const wrapperH = wrapper.clientHeight;

      // Keep the map from being dragged out of view.
      const limitX = Math.max(
        0,
        (img.naturalWidth * current.scale) / 2 - wrapperW / 2,
      );
      const limitY = Math.max(
        0,
        (img.naturalHeight * current.scale) / 2 - wrapperH / 2,
      );
      current.x = Math.max(-limitX, Math.min(limitX, current.x));
      current.y = Math.max(-limitY, Math.min(limitY, current.y));
    },
    ignoreSelector: ".map-pin",
  });
  mapView = view;

  const fitToScreen = () => {
    const wrapperW = wrapper.clientWidth;
    if (wrapperW === 0 || img.naturalWidth === 0) {
      return;
    }
    const wrapperH = wrapper.clientHeight;

    minScale =
      Math.min(wrapperW / img.naturalWidth, wrapperH / img.naturalHeight)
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
