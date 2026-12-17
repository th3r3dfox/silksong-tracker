import {
  assertDefined,
  assertIs,
  assertNotNull,
  includes,
} from "complete-common";
import { getHTMLElement, getHTMLElements } from "../elements.ts";
import type { Tab } from "../render-tab.ts";
import { renderActiveTab, TABS } from "../render-tab.ts";

const LOCAL_STORAGE_KEY = "activeTab";

const sidebarItems = (() => {
  const htmlElements = getHTMLElements(document, ".sidebar-item");

  for (const htmlElement of htmlElements) {
    assertIs(
      htmlElement,
      HTMLAnchorElement,
      "One of the sidebar items was not an anchor element.",
    );
  }

  return htmlElements as readonly HTMLAnchorElement[];
})();

const tocContainer = getHTMLElement("toc");
const mainElement = getHTMLElement("main");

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

  showTab(selectedTab);
  localStorage.setItem(LOCAL_STORAGE_KEY, selectedTab);

  renderActiveTab();
}

/** Marks the sidebar item of a tab as active and shows only that tab's section. */
function showTab(tab: Tab) {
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
  mainElement.style.marginRight = showToc ? "310px" : "0px";
}

function getStoredActiveTab(): Tab {
  const storedActiveTab = localStorage.getItem(LOCAL_STORAGE_KEY);
  if (storedActiveTab !== null && includes(TABS, storedActiveTab)) {
    return storedActiveTab;
  }

  const firstTab = TABS[0];
  assertDefined(firstTab, "Failed to get the first tab.");
  return firstTab;
}
