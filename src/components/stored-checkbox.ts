import type { StoredValue } from "../app/storage.ts";
import { readStoredString, writeStoredString } from "../app/storage.ts";

/**
 * Restores a checkbox from `localStorage`, then saves it and calls `onChange` whenever the user
 * changes it. `onChange` is not called for the restored value.
 */
export function initStoredCheckbox(
  checkbox: HTMLInputElement,
  storedValue: StoredValue,
  onChange: () => void,
): void {
  checkbox.checked = readStoredString(storedValue) === "true";

  checkbox.addEventListener("change", () => {
    writeStoredString(storedValue, checkbox.checked.toString());
    onChange();
  });
}
