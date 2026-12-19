import { getHTMLElementOfType } from "../app/elements.ts";
import { requestRender } from "../app/events.ts";
import { initStoredCheckbox } from "./stored-checkbox.ts";

export const showSpoilers = getHTMLElementOfType(
  "show-spoilers",
  HTMLInputElement,
);

export function initShowSpoilers(): void {
  initStoredCheckbox(showSpoilers, "showSpoilers", () => {
    updateBodyClass();
    requestRender();
  });
  updateBodyClass();
}

function updateBodyClass() {
  document.body.classList.toggle("spoilers-hidden", !showSpoilers.checked);
}
