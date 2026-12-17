import { getHTMLInputElement } from "../elements.ts";
import { renderActiveTab } from "../render-tab.ts";
import { initStoredCheckbox } from "./stored-checkbox.ts";

export const showSpoilers = getHTMLInputElement("show-spoilers");

export function initShowSpoilers(): void {
  initStoredCheckbox(showSpoilers, "showSpoilers", () => {
    updateBodyClass();
    renderActiveTab();
  });
  updateBodyClass();
}

function updateBodyClass() {
  document.body.classList.toggle("spoiler-on", !showSpoilers.checked);
}
