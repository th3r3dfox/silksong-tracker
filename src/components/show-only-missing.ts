import { getHTMLElementOfType } from "../app/elements.ts";
import { requestRender } from "../app/events.ts";
import { initStoredCheckbox } from "./stored-checkbox.ts";

export const showOnlyMissing = getHTMLElementOfType(
  "show-only-missing",
  HTMLInputElement,
);

export function initShowOnlyMissing(): void {
  initStoredCheckbox(showOnlyMissing, "showOnlyMissing", requestRender);
}
