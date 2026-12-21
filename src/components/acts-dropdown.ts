import { assertDefined, includes } from "complete-common";
import { createElement, lazyHTMLElement } from "../app/elements.ts";
import { requestRender } from "../app/events.ts";
import { readStoredArray, writeStoredArray } from "../app/storage.ts";
import type { Act } from "../types/Act.ts";
import { ACT_ROMAN_NUMERALS, ACTS } from "../types/Act.ts";

const getActsDropdownButton = lazyHTMLElement("acts-dropdown-button");
const getActsDropdownMenu = lazyHTMLElement("acts-dropdown-menu");

/** Created when the dropdown is initialized. */
const checkboxes = new Map<Act, HTMLInputElement>();

export function initActsDropdown(): void {
  const actsDropdownButton = getActsDropdownButton();
  const actsDropdownMenu = getActsDropdownMenu();

  // Toggle the menu when the top nav button is clicked.
  actsDropdownButton.addEventListener("click", () => {
    actsDropdownMenu.classList.toggle("hidden");
  });

  // Close the menu if the user clicks outside.
  document.addEventListener("click", (event) => {
    const { target } = event;
    if (
      target instanceof Node
      && !actsDropdownButton.contains(target)
      && !actsDropdownMenu.contains(target)
    ) {
      actsDropdownMenu.classList.add("hidden");
    }
  });

  const storedActs = getStoredActs();
  for (const act of ACTS) {
    const checkbox = createElement("input", "");
    checkbox.type = "checkbox";
    checkbox.checked = storedActs.includes(act);
    checkbox.addEventListener("change", onChange);
    checkboxes.set(act, checkbox);
    actsDropdownMenu.append(
      createElement("label", "", checkbox, ` Act ${ACT_ROMAN_NUMERALS[act]}`),
    );
  }
}

function onChange() {
  let actFilter = getActFilter();

  // Keep Act 1 selected instead of showing an empty page.
  if (actFilter.length === 0) {
    const act1Checkbox = checkboxes.get(1);
    assertDefined(act1Checkbox, "Failed to find the Act 1 checkbox.");
    act1Checkbox.checked = true;
    actFilter = [1];
  }

  writeStoredArray("actFilter", actFilter);

  requestRender();
}

/** The acts whose checkbox is checked. */
export function getActFilter(): readonly Act[] {
  return ACTS.filter((act) => checkboxes.get(act)?.checked === true);
}

/** If there is not a valid stored value, this function will return the default value. */
function getStoredActs(): readonly Act[] {
  const actFilter = readStoredArray("actFilter");
  return actFilter !== undefined
    && actFilter.length > 0
    && actFilter.every((act) => includes(ACTS, act))
    ? actFilter
    : ACTS;
}
