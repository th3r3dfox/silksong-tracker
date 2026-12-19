import { getHTMLElementOfType } from "../app/elements.ts";
import { requestRender } from "../app/events.ts";
import { initStoredCheckbox } from "./stored-checkbox.ts";

const showSpoilers = getHTMLElementOfType("show-spoilers", HTMLInputElement);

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

export function isShowSpoilers(): boolean {
  return showSpoilers.checked;
}
