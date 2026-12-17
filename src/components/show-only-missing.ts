import { getHTMLInputElement } from "../elements.ts";
import { renderActiveTab } from "../render-tab.ts";
import { initStoredCheckbox } from "./stored-checkbox.ts";

export const showOnlyMissing = getHTMLInputElement("show-only-missing");

export function initShowOnlyMissing(): void {
  initStoredCheckbox(showOnlyMissing, "showOnlyMissing", renderActiveTab);
}
