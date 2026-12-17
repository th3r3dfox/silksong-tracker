import type { PanZoomView } from "../components/pan-zoom.ts";
import { attachPanZoom } from "../components/pan-zoom.ts";
import {
  hideMapFiltersButton,
  mapFiltersBody,
  mapSidebar,
  mapWrapper,
  showMapFiltersButton,
  worldMap,
  worldMapStage,
} from "../elements.ts";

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
    ignoreSelector: ".map-pin",
    constrain: (current) => {
      const wrapperW = wrapper.clientWidth;
      const wrapperH = wrapper.clientHeight;
      if (img.naturalWidth === 0 || wrapperW === 0) {
        return;
      }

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
  });
  mapView = view;

  const fitToScreen = () => {
    const wrapperW = wrapper.clientWidth;
    const wrapperH = wrapper.clientHeight;
    if (img.naturalWidth === 0 || wrapperW === 0) {
      return;
    }

    minScale =
      Math.min(wrapperW / img.naturalWidth, wrapperH / img.naturalHeight)
      * FIT_RATIO;
    view.scale = minScale;
    view.x = 0;
    view.y = 0;
    view.apply();
  };

  const observer = new ResizeObserver(() => {
    if (wrapper.clientWidth > 0) {
      fitToScreen();
    }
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
