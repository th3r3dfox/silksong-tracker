import { lazyHTMLElement } from "../app/elements.ts";
import type { StoredValue } from "../app/storage.ts";
import { readStoredString, writeStoredString } from "../app/storage.ts";

interface StoredCheckbox {
  /**
   * Restores the checkbox from `localStorage`, then saves it and calls `onChange` whenever the user
   * changes it. `onChange` is not called for the restored value.
   */
  readonly init: (onChange: () => void) => void;
  readonly isChecked: () => boolean;
}

/** A checkbox of the page whose state is kept in `localStorage`. */
export function storedCheckbox(
  id: string,
  storedValue: StoredValue,
): StoredCheckbox {
  const getCheckbox = lazyHTMLElement(id, HTMLInputElement);

  return {
    init: (onChange) => {
      const checkbox = getCheckbox();
      checkbox.checked = readStoredString(storedValue) === "true";
      checkbox.addEventListener("change", () => {
        writeStoredString(storedValue, checkbox.checked.toString());
        onChange();
      });
    },
    isChecked: () => getCheckbox().checked,
  };
}
