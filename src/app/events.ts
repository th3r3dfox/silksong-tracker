// Modules signal through events instead of calling `renderActiveTab` directly, since the tabs
// import most of the components and a direct import would be circular.

interface Signal {
  readonly emit: () => void;
  /** @returns A function that removes the listener. */
  readonly on: (listener: () => void) => () => void;
}

function createSignal(): Signal {
  // An event target calls every listener even if one of them throws.
  const target = new EventTarget();
  const type = "signal";

  return {
    emit: () => {
      target.dispatchEvent(new Event(type));
    },
    on: (listener) => {
      target.addEventListener(type, listener);
      return () => {
        target.removeEventListener(type, listener);
      };
    },
  };
}

const renderRequested = createSignal();
const progressChanged = createSignal();
const reachabilityLoaded = createSignal();

/** Asks for the active tab to be re-rendered, such as when a filter changes. */
export const requestRender = renderRequested.emit;

export const onRenderRequested = renderRequested.on;

/**
 * Tells listeners outside the active tab (such as the Reset button) that the progress to show has
 * changed: a save was loaded or cleared, or a manual mark changed.
 */
export const notifyProgressChanged = progressChanged.emit;

export const onProgressChanged = progressChanged.on;

/** Re-renders the active tab and tells the other listeners that the progress changed. */
export function refreshProgress(): void {
  requestRender();
  notifyProgressChanged();
}

/** Tells the Progress tab that the items that are out of reach can now be worked out. */
export const notifyReachabilityLoaded = reachabilityLoaded.emit;

export const onReachabilityLoaded = reachabilityLoaded.on;
