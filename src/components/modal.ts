/** Closes a modal with the Escape key or a click on its overlay, outside of the modal itself. */
export function initModalClose(overlay: HTMLElement, close: () => void): void {
  overlay.addEventListener("click", (event) => {
    if (event.target === overlay) {
      close();
    }
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      close();
    }
  });
}
