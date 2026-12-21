import { assertDefined } from "complete-common";
import { onRenderRequested } from "../app/events.ts";
import { runInBackground } from "../app/utils.ts";
import { updateTabMap } from "./map.ts";
import { updateTabProgress } from "./progress.ts";
import { updateTabRawSaveData } from "./raw-save.ts";

export const TABS = ["allprogress", "credits", "map", "rawsave"] as const;
export type Tab = (typeof TABS)[number];

const TAB_TO_UPDATE_FUNCTION = {
  allprogress: updateTabProgress,
  // The credits do not depend on the save, so they are only rendered at startup.
  credits: undefined,
  map: updateTabMap,
  rawsave: updateTabRawSaveData,
} as const satisfies Record<Tab, (() => Promise<void> | void) | undefined>;

/** The tab that is shown on the first visit. */
export const DEFAULT_TAB: Tab = "allprogress";

/** Set by the sidebar before the first render. */
let activeTab: Tab | undefined;

export function setActiveTab(tab: Tab): void {
  activeTab = tab;
}

export function initRenderTab(): void {
  onRenderRequested(renderActiveTab);
}

export function renderActiveTab(): void {
  assertDefined(activeTab, "The active tab was not set.");
  runInBackground(updateTab(activeTab), `Error updating ${activeTab} tab`);
}

async function updateTab(tab: Tab) {
  await TAB_TO_UPDATE_FUNCTION[tab]?.();
}
