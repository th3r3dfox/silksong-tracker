import { isArray } from "complete-common";
import { createElement } from "./elements.ts";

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

/** Returns undefined if the value is missing, is not valid JSON or is not an array. */
export function readStoredArray(
  localStorageKey: string,
): readonly unknown[] | undefined {
  const stored = localStorage.getItem(localStorageKey);
  if (stored === null) {
    return undefined;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(stored);
  } catch {
    return undefined;
  }

  return isArray(parsed) ? parsed : undefined;
}
