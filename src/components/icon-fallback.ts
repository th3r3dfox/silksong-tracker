import { getAssetSrc, PLACEHOLDER_ICON_PATH } from "../asset-paths.ts";

const PLACEHOLDER_ICON_SRC = getAssetSrc(PLACEHOLDER_ICON_PATH);

function handleIconLoadError(event: Event) {
  const img = event.target;
  if (!(img instanceof HTMLImageElement)) {
    return;
  }

  const isItemIcon = img.dataset["itemIcon"] !== undefined;
  if (!isItemIcon || img.getAttribute("src") === PLACEHOLDER_ICON_SRC) {
    return;
  }

  img.src = PLACEHOLDER_ICON_SRC;
}

/** Makes the image show a placeholder if it fails to load. */
export function markAsItemIcon(img: HTMLImageElement): void {
  img.dataset["itemIcon"] = "";
}

/** Shows a placeholder for any item icon that fails to load. */
export function initIconFallback(): void {
  // The "error" event does not bubble, so it has to be caught in the capture phase.
  document.addEventListener("error", handleIconLoadError, { capture: true });
}
