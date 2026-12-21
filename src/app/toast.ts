import { runInBackground } from "./async.ts";
import { createElement } from "./elements.ts";

export function showToast(message: string): void {
  const toast = createElement("div", "toast", message);
  document.body.append(toast);
  setTimeout(() => {
    toast.remove();
  }, 2500);
}

/** Copies the text in the background, then shows the message, or an error if it failed. */
export function copyToClipboard(text: string, successMessage: string): void {
  runInBackground(
    writeToClipboard(text, successMessage),
    "Failed to copy to the clipboard",
  );
}

async function writeToClipboard(text: string, successMessage: string) {
  try {
    await navigator.clipboard.writeText(text);
  } catch (error) {
    console.error("Clipboard error:", error);
    showToast("Unable to copy to the clipboard.");
    return;
  }

  showToast(successMessage);
}
