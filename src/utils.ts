export function showToast(message: string): void {
  const toast = document.createElement("div");
  toast.textContent = message;
  toast.style.cssText = `
    position: fixed;
    bottom: 20px;
    left: 50%;
    transform: translateX(-50%);
    background: #333;
    color: white;
    padding: 10px 18px;
    border-radius: 6px;
    font-size: 0.9rem;
    z-index: 9999;
    box-shadow: 0 0 6px rgba(0,0,0,0.3);
  `;
  document.body.append(toast);
  setTimeout(() => {
    toast.remove();
  }, 2500);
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

/** Creates an element with a class and children (elements or text). */
export function createElement<K extends keyof HTMLElementTagNameMap>(
  tagName: K,
  className: string,
  ...children: ReadonlyArray<Node | string>
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tagName);
  element.className = className;
  element.append(...children);
  return element;
}

/** Creates a Font Awesome icon, such as "fa-arrow-up". */
export function createIcon(name: string): HTMLElement {
  const icon = document.createElement("i");
  icon.className = `fa-solid ${name}`;
  return icon;
}
