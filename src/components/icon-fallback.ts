import { BASE_PATH } from "../constants.ts";

const PLACEHOLDER_ICON_PATH = `${BASE_PATH}/assets/icons/placeholder.png`;

function handleIconLoadError(event: Event) {
  const img = event.target;
  if (!(img instanceof HTMLImageElement)) {
    return;
  }

  const isItemIcon =
    img.closest(".boss") !== null
    || img.classList.contains("info-image")
    || img.classList.contains("map-pin");
  if (!isItemIcon || img.getAttribute("src") === PLACEHOLDER_ICON_PATH) {
    return;
  }

  img.src = PLACEHOLDER_ICON_PATH;
}

/** Shows a placeholder for any item icon that fails to load. */
export function initIconFallback(): void {
  // The "error" event does not bubble, so it has to be caught in the capture phase.
  document.addEventListener("error", handleIconLoadError, { capture: true });
}
