export function showToast(message: string): void {
  const toast = createElement("div", "toast", message);
  document.body.append(toast);
  setTimeout(() => {
    toast.remove();
  }, 2500);
}

/** Runs a promise without waiting for it, logging the error if it rejects. */
export function runInBackground(
  promise: Promise<unknown>,
  context: string,
): void {
  // Awaiting would make the caller wait, which is what this function avoids.
  // eslint-disable-next-line unicorn/prefer-await
  promise.catch((error: unknown) => {
    console.error(`${context}:`, error);
  });
}

export async function copyToClipboard(
  text: string,
  successMessage: string,
): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
  } catch (error) {
    console.error("Clipboard error:", error);
    showToast("Unable to copy to the clipboard.");
    return;
  }

  showToast(successMessage);
}

/** Creates an element with a class (if not empty) and children (elements or text). */
export function createElement<K extends keyof HTMLElementTagNameMap>(
  tagName: K,
  className: string,
  ...children: ReadonlyArray<Node | string>
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tagName);
  if (className !== "") {
    element.className = className;
  }
  element.append(...children);
  return element;
}

/** Creates a Font Awesome icon, such as "fa-arrow-up". */
export function createIcon(name: string): HTMLElement {
  return createElement("i", `fa-solid ${name}`);
}

/** Creates an image that cannot be dragged, such as a map or the icon of a pin. */
export function createImage(
  src: string,
  className: string,
  alt = "",
): HTMLImageElement {
  const img = createElement("img", className);
  img.src = src;
  img.alt = alt;
  img.draggable = false;
  return img;
}
