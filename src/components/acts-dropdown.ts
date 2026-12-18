import {
  assertDefined,
  includes,
  isArray,
  parseIntSafe,
} from "complete-common";
import { getHTMLElement } from "../elements.ts";
import { requestRender } from "../events.ts";
import type { Act } from "../types/Act.ts";
import { ACTS } from "../types/Act.ts";

const LOCAL_STORAGE_KEY = "actsDropdown";

const actsDropdownButton = getHTMLElement("acts-dropdown-button");
const actsDropdownMenu = getHTMLElement("acts-dropdown-menu");

const checkboxInfos: ReadonlyArray<{ act: Act; checkbox: HTMLInputElement }> =
  (() => {
    const checkboxesList = actsDropdownMenu.querySelectorAll<HTMLInputElement>(
      "input[type='checkbox']",
    );

    return Array.from(checkboxesList, (checkbox) => {
      const { value } = checkbox;

      const act = parseIntSafe(value);
      assertDefined(
        act,
        `Failed to parse an act number from a checkbox: ${value}`,
      );

      if (!includes(ACTS, act)) {
        throw new TypeError(`An act checkbox has an invalid value: ${act}`);
      }

      return {
        act,
        checkbox,
      };
    });
  })();

export function initActsDropdown(): void {
  // Toggle the menu when the top nav button is clicked.
  actsDropdownButton.addEventListener("click", () => {
    actsDropdownMenu.classList.toggle("hidden");
  });

  // Close the menu if the user clicks outside.
  document.addEventListener("click", (event) => {
    const { target } = event;
    if (
      target !== null
      && target instanceof Node
      && !actsDropdownButton.contains(target)
      && !actsDropdownMenu.contains(target)
    ) {
      actsDropdownMenu.classList.add("hidden");
    }
  });

  // Update the filter when any checkbox changes.
  for (const checkboxInfo of checkboxInfos) {
    const { checkbox } = checkboxInfo;
    checkbox.addEventListener("change", onChange);
  }

  // Restore the previous state of the checkboxes from `localStorage`.
  const actFilter = getStoredActFilter();
  for (const checkboxInfo of checkboxInfos) {
    const { act, checkbox } = checkboxInfo;
    checkbox.checked = actFilter.includes(act);
  }
}

function onChange() {
  const selectedActs = checkboxInfos
    .filter((checkboxInfo) => checkboxInfo.checkbox.checked)
    .map((checkboxInfo) => checkboxInfo.act);

  // Keep Act 1 selected instead of showing empty page.
  if (selectedActs.length === 0) {
    const act1CheckboxInfo = checkboxInfos.find((info) => info.act === 1);
    assertDefined(act1CheckboxInfo, "Failed to find the Act 1 checkbox.");
    act1CheckboxInfo.checkbox.checked = true;
    selectedActs.push(1);
  }

  // Save selection
  const selectedActsString = JSON.stringify(selectedActs);
  localStorage.setItem(LOCAL_STORAGE_KEY, selectedActsString);

  requestRender();
}

function parseActFilter(actFilterString: string): readonly Act[] | undefined {
  let actFilter: unknown;
  try {
    actFilter = JSON.parse(actFilterString);
  } catch {
    return undefined;
  }

  return isArray(actFilter)
    && actFilter.length > 0
    && actFilter.every((act) => includes(ACTS, act))
    ? actFilter
    : undefined;
}

/** If there is not a valid stored value, this function will return the default value. */
export function getStoredActFilter(): readonly Act[] {
  const actFilterString = localStorage.getItem(LOCAL_STORAGE_KEY);
  if (actFilterString === null) {
    return ACTS;
  }

  const actFilter = parseActFilter(actFilterString);
  if (actFilter !== undefined) {
    return actFilter;
  }

  console.warn(
    `The "${LOCAL_STORAGE_KEY}" localStorage value must be a non-empty array of valid acts instead of: ${actFilterString}`,
  );
  console.warn(
    `Rewriting the "${LOCAL_STORAGE_KEY}" localStorage value to default.`,
  );
  localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(ACTS));

  return ACTS;
}
