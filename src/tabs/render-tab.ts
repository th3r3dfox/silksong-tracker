import { runInBackground } from "../app/async.ts";
import { onRenderRequested } from "../app/events.ts";
import { updateTabMap } from "./map.ts";
import type { Tab } from "./navigation.ts";
import { getActiveTab } from "./navigation.ts";
import { updateTabProgress } from "./progress.ts";
import { updateTabRawSaveData } from "./raw-save.ts";

const TAB_TO_UPDATE_FUNCTION = {
  allprogress: updateTabProgress,
  // The credits do not depend on the save, so they are only rendered at startup.
  credits: undefined,
  map: updateTabMap,
  rawsave: updateTabRawSaveData,
} as const satisfies Record<Tab, (() => Promise<void> | void) | undefined>;

export function initRenderTab(): void {
  onRenderRequested(renderActiveTab);
}

export function renderActiveTab(): void {
  const activeTab = getActiveTab();
  runInBackground(updateTab(activeTab), `Error updating ${activeTab} tab`);
}

async function updateTab(tab: Tab) {
  await TAB_TO_UPDATE_FUNCTION[tab]?.();
}
