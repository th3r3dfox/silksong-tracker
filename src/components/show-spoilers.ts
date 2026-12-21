import { lazyHTMLElement } from "../app/elements.ts";
import { requestRender } from "../app/events.ts";
import { initStoredCheckbox } from "./stored-checkbox.ts";

const getShowSpoilersCheckbox = lazyHTMLElement(
  "show-spoilers",
  HTMLInputElement,
);

export function initShowSpoilers(): void {
  initStoredCheckbox(getShowSpoilersCheckbox(), "showSpoilers", () => {
    updateBodyClass();
    requestRender();
  });
  updateBodyClass();
}

function updateBodyClass() {
  document.body.classList.toggle("spoilers-hidden", !isShowSpoilers());
}

export function isShowSpoilers(): boolean {
  return getShowSpoilersCheckbox().checked;
}
