import { lazyHTMLElement } from "../app/elements.ts";
import { requestRender } from "../app/events.ts";
import { initStoredCheckbox } from "./stored-checkbox.ts";

const getShowOnlyMissingCheckbox = lazyHTMLElement(
  "show-only-missing",
  HTMLInputElement,
);

export function initShowOnlyMissing(): void {
  initStoredCheckbox(
    getShowOnlyMissingCheckbox(),
    "showOnlyMissing",
    requestRender,
  );
}

export function isShowOnlyMissing(): boolean {
  return getShowOnlyMissingCheckbox().checked;
}
