import {
  assertDefined,
  assertIs,
  assertNotNull,
  includes,
} from "complete-common";
import { onRenderRequested } from "./events.ts";
import { updateTabCredits } from "./tabs/credits.ts";
import { updateTabMap } from "./tabs/map.ts";
import { updateTabProgress } from "./tabs/progress.ts";
import { updateTabRawSaveData } from "./tabs/raw-save.ts";
import { runInBackground } from "./utils.ts";

const TAB_TO_UPDATE_FUNCTION = {
  allprogress: updateTabProgress,
  credits: updateTabCredits,
  map: updateTabMap,
  rawsave: updateTabRawSaveData,
} as const;

export const TABS = Object.keys(TAB_TO_UPDATE_FUNCTION) as ReadonlyArray<
  keyof typeof TAB_TO_UPDATE_FUNCTION
>;
export type Tab = (typeof TABS)[number];

export function initRenderTab(): void {
  onRenderRequested(renderActiveTab);
}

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

  runInBackground(updateTab(activeTab), `Error updating ${activeTab} tab`);
}

async function updateTab(tab: Tab) {
  await TAB_TO_UPDATE_FUNCTION[tab]();
}
