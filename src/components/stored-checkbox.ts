/**
 * Restores a checkbox from `localStorage`, then saves it and calls `onChange` whenever the user
 * changes it. `onChange` is not called for the restored value.
 */
export function initStoredCheckbox(
  checkbox: HTMLInputElement,
  localStorageKey: string,
  onChange: () => void,
): void {
  checkbox.checked = localStorage.getItem(localStorageKey) === "true";

  checkbox.addEventListener("change", () => {
    localStorage.setItem(localStorageKey, checkbox.checked.toString());
    onChange();
  });
}
