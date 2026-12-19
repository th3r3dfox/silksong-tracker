// Modules signal through events instead of calling `renderActiveTab` directly, since the tabs
// import most of the components and a direct import would be circular.

const RENDER_REQUESTED_EVENT = "render-requested";
const PROGRESS_CHANGED_EVENT = "progress-changed";
const REACHABILITY_LOADED_EVENT = "reachability-loaded";

/** Asks for the active tab to be re-rendered, such as when a filter changes. */
export function requestRender(): void {
  globalThis.dispatchEvent(new Event(RENDER_REQUESTED_EVENT));
}

export function onRenderRequested(listener: () => void): void {
  globalThis.addEventListener(RENDER_REQUESTED_EVENT, listener);
}

/**
 * Tells listeners outside the active tab (such as the Reset button) that the progress to show has
 * changed: a save was loaded or cleared, or a manual mark changed.
 */
export function notifyProgressChanged(): void {
  globalThis.dispatchEvent(new Event(PROGRESS_CHANGED_EVENT));
}

export function onProgressChanged(listener: () => void): void {
  globalThis.addEventListener(PROGRESS_CHANGED_EVENT, listener);
}

/** Re-renders the active tab and tells the other listeners that the progress changed. */
export function refreshProgress(): void {
  requestRender();
  notifyProgressChanged();
}

/** Tells the Progress tab that the items that are out of reach can now be worked out. */
export function notifyReachabilityLoaded(): void {
  globalThis.dispatchEvent(new Event(REACHABILITY_LOADED_EVENT));
}

export function onReachabilityLoaded(listener: () => void): void {
  globalThis.addEventListener(REACHABILITY_LOADED_EVENT, listener);
}
