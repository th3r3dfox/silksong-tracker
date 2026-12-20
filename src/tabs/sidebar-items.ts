import {
  assertDefined,
  assertIs,
  assertNotNull,
  includes,
} from "complete-common";
import {
  getHTMLElement,
  getHTMLElements,
  getHTMLElementsOfType,
} from "../app/elements.ts";
import { mainElement } from "../app/page-elements.ts";
import { readStoredString, writeStoredString } from "../app/storage.ts";
import type { Tab } from "./render-tab.ts";
import {
  DEFAULT_TAB,
  renderActiveTab,
  setActiveTab,
  TABS,
} from "./render-tab.ts";

const sidebarItems = getHTMLElementsOfType(
  document,
  ".sidebar-item",
  HTMLAnchorElement,
);

const tocContainer = getHTMLElement("toc");

export function initSidebarItems(): void {
  for (const anchor of sidebarItems) {
    anchor.addEventListener("click", onClick);
  }

  // Restore the previous active tab from `localStorage`.
  showTab(getStoredActiveTab());
}

function onClick(pointerEvent: PointerEvent) {
  pointerEvent.preventDefault();

  const { currentTarget } = pointerEvent;
  assertNotNull(currentTarget, "Failed to get the target of a pointer event.");
  assertIs(
    currentTarget,
    HTMLAnchorElement,
    "Failed to narrow the target of a pointer event to an HTML anchor element.",
  );

  const selectedTab = currentTarget.dataset["tab"];
  assertDefined(
    selectedTab,
    "Failed to find the tab corresponding to an anchor element.",
  );
  if (!includes(TABS, selectedTab)) {
    throw new Error(`The selected tab was not valid: ${selectedTab}`);
  }

  openTab(selectedTab);
}

/** Switches to a tab and remembers it for the next visit. */
export function openTab(tab: Tab): void {
  showTab(tab);
  writeStoredString("activeTab", tab);

  renderActiveTab();
}

/** Marks the sidebar item of a tab as active and shows only that tab's section. */
function showTab(tab: Tab) {
  setActiveTab(tab);

  for (const sidebarItem of sidebarItems) {
    sidebarItem.classList.toggle(
      "is-active",
      sidebarItem.dataset["tab"] === tab,
    );
  }

  const sections = getHTMLElements(document, ".tab");
  for (const section of sections) {
    section.classList.toggle("hidden", section.id !== `${tab}-section`);
  }

  // The table of contents only belongs to the Progress tab.
  const showToc = tab === "allprogress";
  tocContainer.classList.toggle("hidden", !showToc);
  mainElement.classList.toggle("has-toc", showToc);
}

function getStoredActiveTab(): Tab {
  const storedActiveTab = readStoredString("activeTab");
  return storedActiveTab !== undefined && includes(TABS, storedActiveTab)
    ? storedActiveTab
    : DEFAULT_TAB;
}
