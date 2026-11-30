import {
  assertDefined,
  assertIs,
  assertNotNull,
  includes,
} from "complete-common";
import { showOnlyMissing } from "./components/show-only-missing.ts";
import { getHTMLElements, tocList } from "./elements.ts";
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

  // Show the TOC only when the 'allprogress' tab is active.
  tocList.style.display = activeTab === "allprogress" ? "" : "none";

  // Call the update function for the selected tab.
  const func = TAB_TO_UPDATE_FUNCTION[activeTab];

  if (activeTab === "map") {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        updateTabMap();
      });
    });
    return;
  }

  const result = func();

  // Handle promise if the function returns one.
  if (result instanceof Promise) {
    result.catch((error: unknown) => {
      console.error(`Error updating ${activeTab} tab:`, error);
    });
  }

  // Apply missing filter when viewing the 'allprogress' tab.
  if (activeTab === "allprogress") {
    applyMissingFilter();
  }
}

function applyMissingFilter() {
  const showMissingOnly = showOnlyMissing.checked;

  const mainSectionBlocks = getHTMLElements(document, ".main-section-block");
  for (const section of mainSectionBlocks) {
    assertIs(
      section,
      HTMLDivElement,
      'An element with the "main-section-block" class was not a div element.',
    );

    // Virtualized blocks have no cards in the DOM; the renderer already applied the filter.
    if (section.dataset["unmounted"] !== undefined) {
      continue;
    }

    let hasVisible = false;

    const bosses = getHTMLElements(section, ".boss");
    for (const div of bosses) {
      assertIs(
        div,
        HTMLDivElement,
        'An element with the "boss" class was not a div element.',
      );

      if (showMissingOnly) {
        if (div.classList.contains("done")) {
          div.style.display = "none";
        } else {
          div.style.display = "";
          hasVisible = true;
        }
      } else {
        div.style.display = "";
        hasVisible = true;
      }
    }

    // Hide the section if it has no visible elements.
    section.style.display = hasVisible ? "" : "none";
  }
}
