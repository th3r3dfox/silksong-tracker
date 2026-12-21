import { assertDefined, includes } from "complete-common";
import {
  getHTMLElementsOfType,
  lazy,
  lazyHTMLElement,
} from "../app/elements.ts";
import { requestRender } from "../app/events.ts";
import { getMainElement } from "../app/page-elements.ts";
import { readStoredChoice, writeStoredString } from "../app/storage.ts";

const TABS = ["allprogress", "credits", "map", "rawsave"] as const;
export type Tab = (typeof TABS)[number];

/** The tab that is shown on the first visit. */
export const DEFAULT_TAB: Tab = "allprogress";

const getSidebarItems = lazy(() =>
  getHTMLElementsOfType(document, ".sidebar-item", HTMLButtonElement),
);
const getTabSections = lazy(() =>
  getHTMLElementsOfType(document, ".tab", HTMLElement),
);
const getTocContainer = lazyHTMLElement("toc");

/** Set by `initTabNavigation` before the first render. */
let activeTab: Tab | undefined;

export function getActiveTab(): Tab {
  assertDefined(activeTab, "The active tab was not set.");
  return activeTab;
}

export function initTabNavigation(): void {
  for (const sidebarItem of getSidebarItems()) {
    const { tab } = sidebarItem.dataset;
    if (!includes(TABS, tab)) {
      throw new Error(`A sidebar item has a tab that is not valid: ${tab}`);
    }

    sidebarItem.addEventListener("click", () => {
      openTab(tab);
    });
  }

  // Restore the previous active tab from `localStorage`.
  showTab(getStoredActiveTab());
}

/** Switches to a tab, renders it and remembers it for the next visit. */
export function openTab(tab: Tab): void {
  showTab(tab);
  writeStoredString("activeTab", tab);

  requestRender();
}

/** Marks the sidebar item of a tab as active and shows only that tab's section. */
function showTab(tab: Tab) {
  activeTab = tab;

  for (const sidebarItem of getSidebarItems()) {
    sidebarItem.classList.toggle(
      "is-active",
      sidebarItem.dataset["tab"] === tab,
    );
  }

  for (const section of getTabSections()) {
    section.classList.toggle("hidden", section.id !== `${tab}-section`);
  }

  // The table of contents only belongs to the Progress tab.
  const showToc = tab === "allprogress";
  getTocContainer().classList.toggle("hidden", !showToc);
  getMainElement().classList.toggle("has-toc", showToc);
}

function getStoredActiveTab(): Tab {
  return readStoredChoice("activeTab", TABS) ?? DEFAULT_TAB;
}
