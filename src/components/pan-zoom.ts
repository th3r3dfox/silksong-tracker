import { clamp } from "complete-common";

/** The position of content panned and zoomed inside a viewport, centered by default. */
// The position is changed in place by the callers and the event listeners.
// eslint-disable-next-line complete/type-declaration-immutability
export interface PanZoomView {
  scale: number;
  x: number;
  y: number;
  /** Writes the current position to the content's transform. */
  apply: () => void;
}

interface PanZoomOptions {
  readonly getMinScale: () => number;
  /** Adjusts the position after every move, for example to keep the content in view. */
  readonly constrain?: (view: PanZoomView) => void;
  /** A pointer down on an element matching this selector does not start a drag. */
  readonly ignoreSelector?: string;
}

const WHEEL_ZOOM_FACTOR = 1.1;
const MAX_SCALE = 6;

/**
 * Lets the user zoom `content` with the wheel and pan it by dragging inside `viewport`. The
 * elements are styled by the "pan-zoom-viewport" and "pan-zoom-stage" classes.
 */
export function attachPanZoom(
  viewport: HTMLElement,
  content: HTMLElement,
  options: PanZoomOptions,
): PanZoomView {
  const view: PanZoomView = {
    scale: 1,
    x: 0,
    y: 0,
    apply: () => {
      options.constrain?.(view);
      content.style.transform = `translate(-50%, -50%) translate3d(${view.x}px, ${view.y}px, 0) scale(${view.scale})`;
    },
  };

  viewport.addEventListener(
    "wheel",
    (event) => {
      event.preventDefault();

      // A horizontal scroll (e.g. on a trackpad) has no zoom direction.
      if (event.deltaY === 0) {
        return;
      }

      // Zoom around the mouse position, measured from the center of the viewport.
      const rect = viewport.getBoundingClientRect();
      const mouseX = event.clientX - rect.left - rect.width / 2;
      const mouseY = event.clientY - rect.top - rect.height / 2;

      const factor =
        event.deltaY < 0 ? WHEEL_ZOOM_FACTOR : 1 / WHEEL_ZOOM_FACTOR;
      const newScale = clamp(
        view.scale * factor,
        options.getMinScale(),
        MAX_SCALE,
      );

      if (newScale !== view.scale) {
        const actualFactor = newScale / view.scale;
        view.x = mouseX - (mouseX - view.x) * actualFactor;
        view.y = mouseY - (mouseY - view.y) * actualFactor;
        view.scale = newScale;
      }

      view.apply();
    },
    { passive: false },
  );

  let dragging = false;
  let lastX = 0;
  let lastY = 0;

  viewport.addEventListener("dragstart", (event) => {
    event.preventDefault();
  });

  viewport.addEventListener("pointerdown", (event) => {
    if (
      event.button !== 0
      || (options.ignoreSelector !== undefined
        && event.target instanceof Element
        && event.target.closest(options.ignoreSelector) !== null)
    ) {
      return;
    }

    // Stops the browser from starting a native image drag or text selection.
    event.preventDefault();
    dragging = true;
    lastX = event.clientX;
    lastY = event.clientY;
    viewport.setPointerCapture(event.pointerId);
    viewport.style.cursor = "grabbing";
  });

  viewport.addEventListener("pointermove", (event) => {
    if (!dragging) {
      return;
    }

    event.preventDefault();
    view.x += event.clientX - lastX;
    view.y += event.clientY - lastY;
    lastX = event.clientX;
    lastY = event.clientY;
    view.apply();
  });

  const stopDrag = (event: PointerEvent) => {
    dragging = false;
    if (viewport.hasPointerCapture(event.pointerId)) {
      viewport.releasePointerCapture(event.pointerId);
    }
    viewport.style.cursor = "";
  };

  viewport.addEventListener("pointerup", stopDrag);
  viewport.addEventListener("pointercancel", stopDrag);
  viewport.addEventListener("pointerleave", stopDrag);

  return view;
}
