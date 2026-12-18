import { renderActiveTab } from "./render-tab.ts";

const PROGRESS_CHANGED_EVENT = "progress-changed";

/**
 * Tells listeners outside the active tab (such as the map pins) that the progress to show has
 * changed: a save was loaded or cleared, or a manual mark changed. The active tab is re-rendered by
 * `renderActiveTab` instead.
 */
export function notifyProgressChanged(): void {
  globalThis.dispatchEvent(new Event(PROGRESS_CHANGED_EVENT));
}

export function onProgressChanged(listener: () => void): void {
  globalThis.addEventListener(PROGRESS_CHANGED_EVENT, listener);
}

/** Re-renders the active tab and tells the other listeners that the progress changed. */
export function refreshProgress(): void {
  renderActiveTab();
  notifyProgressChanged();
}
