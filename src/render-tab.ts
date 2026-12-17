import {
  assertDefined,
  assertIs,
  assertNotNull,
  includes,
} from "complete-common";
import { updateTabCredits } from "./tabs/credits.ts";
import { updateTabMap } from "./tabs/map.ts";
import { updateTabProgress } from "./tabs/progress.ts";
import { updateTabRawSaveData } from "./tabs/raw-save.ts";

const TAB_TO_UPDATE_FUNCTION = {
  allprogress: updateTabProgress,
  rawsave: updateTabRawSaveData,
  map: updateTabMap,
  credits: updateTabCredits,
} as const;

export const TABS = Object.keys(TAB_TO_UPDATE_FUNCTION) as ReadonlyArray<
  keyof typeof TAB_TO_UPDATE_FUNCTION
>;
export type Tab = (typeof TABS)[number];

export function renderActiveTab(): void {
  // Get the currently active sidebar element.
  const activeElement = document.querySelector(".sidebar-item.is-active");
  assertNotNull(activeElement, "Failed to get the active element.");
  assertIs(
    activeElement,
    HTMLAnchorElement,
    "The active element was not an HTML anchor element.",
  );

  // Get the active tab name.
  const activeTab = activeElement.dataset["tab"];
  assertDefined(
    activeTab,
    "Failed to get the name of the active tab from the active element.",
  );
  if (!includes(TABS, activeTab)) {
    throw new TypeError(`The active tab was not valid: ${activeTab}`);
  }

  // The map is measured when it is fitted, so wait until the newly shown tab has been laid out.
  if (activeTab === "map") {
    requestAnimationFrame(() => {
      requestAnimationFrame(updateTabMap);
    });
    return;
  }

  const result = TAB_TO_UPDATE_FUNCTION[activeTab]();

  // Handle promise if the function returns one.
  if (result instanceof Promise) {
    result.catch((error: unknown) => {
      console.error(`Error updating ${activeTab} tab:`, error);
    });
  }
}
