import { assertDefined, includes } from "complete-common";
import { createElement, getHTMLElement } from "../app/elements.ts";
import { requestRender } from "../app/events.ts";
import { readStoredArray } from "../app/utils.ts";
import type { Act } from "../types/Act.ts";
import { ACT_ROMAN_NUMERALS, ACTS } from "../types/Act.ts";

const LOCAL_STORAGE_KEY = "actsDropdown";

const actsDropdownButton = getHTMLElement("acts-dropdown-button");
const actsDropdownMenu = getHTMLElement("acts-dropdown-menu");

const checkboxes: ReadonlyMap<Act, HTMLInputElement> = new Map(
  ACTS.map((act) => {
    const checkbox = createElement("input", "");
    checkbox.type = "checkbox";
    return [act, checkbox];
  }),
);

export function initActsDropdown(): void {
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
  for (const [act, checkbox] of checkboxes) {
    checkbox.checked = storedActs.includes(act);
    checkbox.addEventListener("change", onChange);
    actsDropdownMenu.append(
      createElement("label", "", checkbox, ` Act ${ACT_ROMAN_NUMERALS[act]}`),
    );
  }
}

function onChange() {
  // Keep Act 1 selected instead of showing an empty page.
  if (getActFilter().length === 0) {
    const act1Checkbox = checkboxes.get(1);
    assertDefined(act1Checkbox, "Failed to find the Act 1 checkbox.");
    act1Checkbox.checked = true;
  }

  localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(getActFilter()));

  requestRender();
}

/** The acts whose checkbox is checked. */
export function getActFilter(): readonly Act[] {
  return ACTS.filter((act) => checkboxes.get(act)?.checked === true);
}

/** If there is not a valid stored value, this function will return the default value. */
function getStoredActs(): readonly Act[] {
  const actFilter = readStoredArray(LOCAL_STORAGE_KEY);
  return actFilter !== undefined
    && actFilter.length > 0
    && actFilter.every((act) => includes(ACTS, act))
    ? actFilter
    : ACTS;
}
