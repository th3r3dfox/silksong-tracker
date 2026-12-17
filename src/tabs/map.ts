import type { PanZoomView } from "../components/pan-zoom.ts";
import { attachPanZoom } from "../components/pan-zoom.ts";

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

  const img = document.querySelector<HTMLImageElement>("#worldMap");
  const stage = document.querySelector<HTMLElement>("#worldMapStage");
  const wrapper = document.querySelector<HTMLElement>(".map-wrapper");

  if (!img || !stage || !wrapper) {
    return;
  }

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

  const toggleHide = document.querySelector<HTMLButtonElement>(
    "#toggle-map-filters",
  );
  const toggleShow = document.querySelector<HTMLButtonElement>(
    "#toggle-map-filters-collapsed",
  );
  const filtersBody = document.querySelector<HTMLElement>("#map-filters-body");
  const sidebar = document.querySelector<HTMLElement>(".map-sidebar");

  const openFilters = () => {
    filtersBody?.classList.add("open");
    sidebar?.classList.remove("collapsed");
  };

  const closeFilters = () => {
    filtersBody?.classList.remove("open");
    sidebar?.classList.add("collapsed");
  };

  toggleHide?.addEventListener("click", closeFilters);
  toggleShow?.addEventListener("click", openFilters);
}
