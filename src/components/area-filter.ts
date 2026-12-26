import { AREAS, getAreaDLC } from "../analysis/areas.ts";
import {
  createElement,
  createImage,
  lazyHTMLElement,
} from "../app/elements.ts";
import { requestRender } from "../app/events.ts";
import { readStoredChoice, writeStoredString } from "../app/storage.ts";
import { getAssetSrc } from "../asset-paths.ts";
import type { DLC } from "../types/DLC.ts";
import { DLC_ICONS, DLC_LABELS } from "../types/DLC.ts";
import { initDropdown } from "./dropdown.ts";

const getAreaDropdownButton = lazyHTMLElement("area-dropdown-button");
const getAreaDropdownLabel = lazyHTMLElement("area-dropdown-label");
const getAreaDropdownMenu = lazyHTMLElement("area-dropdown-menu");

const ALL_AREAS_LABEL = "All areas";

/** The radio button of each area. The key of the one that shows every area is undefined. */
const radios = new Map<string | undefined, HTMLInputElement>();

let selectedArea: string | undefined;

/** Must be called after the DLC dropdown is initialized, since it takes the checked DLCs. */
export function initAreaFilter(dlcs: readonly DLC[]): void {
  const areaDropdownButton = getAreaDropdownButton();
  const areaDropdownMenu = getAreaDropdownMenu();
  initDropdown(areaDropdownButton, areaDropdownMenu);

  // The arrow keys move between the areas once one has the focus.
  areaDropdownButton.addEventListener("click", () => {
    radios.get(selectedArea)?.focus();
  });

  areaDropdownMenu.append(
    ...[undefined, ...AREAS].map((area) => createAreaOption(area)),
  );

  // The radio buttons are not visible, so a click on one is only simulated by the browser, when its
  // label is clicked or an arrow key is pressed. Only a real click closes the menu.
  areaDropdownMenu.addEventListener("click", ({ target }) => {
    if (!(target instanceof HTMLInputElement)) {
      areaDropdownMenu.classList.add("hidden");
    }
  });

  selectArea(readStoredChoice("areaFilter", AREAS));
  updateAreaFilterOptions(dlcs);
}

function createAreaOption(area: string | undefined): HTMLElement {
  const radio = createElement("input", "");
  radio.type = "radio";
  radio.name = "area-filter";
  radio.addEventListener("change", () => {
    selectArea(area);
    writeStoredString("areaFilter", area ?? "");
    requestRender();
  });
  radios.set(area, radio);

  const option = createElement("label", "", radio, area ?? ALL_AREAS_LABEL);
  const dlc = area === undefined ? undefined : getAreaDLC(area);
  if (dlc !== undefined) {
    option.append(
      createImage(getAssetSrc(DLC_ICONS[dlc]), "dlc-icon", DLC_LABELS[dlc]),
    );
  }
  return option;
}

function selectArea(area: string | undefined) {
  selectedArea = area;
  getAreaDropdownLabel().textContent = area ?? ALL_AREAS_LABEL;

  const radio = radios.get(area);
  if (radio !== undefined) {
    radio.checked = true;
  }
}

/**
 * Only lists the areas of the base game and of these DLCs. If the selected area is no longer
 * listed, every area is shown.
 */
export function updateAreaFilterOptions(dlcs: readonly DLC[]): void {
  for (const [area, radio] of radios) {
    const dlc = area === undefined ? undefined : getAreaDLC(area);
    const isListed = dlc === undefined || dlcs.includes(dlc);
    radio.disabled = !isListed;
    radio.parentElement?.classList.toggle("hidden", !isListed);

    if (isListed || area !== selectedArea) {
      continue;
    }

    selectArea(undefined);
    writeStoredString("areaFilter", "");
  }
}

/** Returns undefined when every area is shown. */
export function getAreaFilter(): string | undefined {
  return selectedArea;
}
