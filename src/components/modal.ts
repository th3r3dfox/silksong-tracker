/** The overlays of the open modals, with the one on top last. */
const openOverlays: HTMLElement[] = [];

let isEscapeHandled = false;

export function showModal(overlay: HTMLElement): void {
  removeOpenOverlay(overlay);
  openOverlays.push(overlay);
  overlay.classList.remove("hidden");
}

export function hideModal(overlay: HTMLElement): void {
  removeOpenOverlay(overlay);
  overlay.classList.add("hidden");
}

function removeOpenOverlay(overlay: HTMLElement) {
  const index = openOverlays.indexOf(overlay);
  if (index !== -1) {
    openOverlays.splice(index, 1);
  }
}

function onKeyDown(event: KeyboardEvent) {
  if (event.key !== "Escape") {
    return;
  }

  const topOverlay = openOverlays.at(-1);
  if (topOverlay !== undefined) {
    hideModal(topOverlay);
  }
}

/**
 * Closes a modal with its close button or a click on its overlay, outside of the modal itself. The
 * Escape key closes the modal on top.
 */
export function initModal(
  overlay: HTMLElement,
  closeButton: HTMLElement,
): void {
  overlay.addEventListener("click", (event) => {
    if (event.target === overlay) {
      hideModal(overlay);
    }
  });
  closeButton.addEventListener("click", () => {
    hideModal(overlay);
  });

  if (isEscapeHandled) {
    return;
  }

  document.addEventListener("keydown", onKeyDown);
  isEscapeHandled = true;
}
