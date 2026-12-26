import { getDLCsOfVersion } from "../analysis/dlcs.ts";
import {
  createElement,
  createImage,
  lazyHTMLElement,
} from "../app/elements.ts";
import { requestRender } from "../app/events.ts";
import type { LoadedSave } from "../app/save-store.ts";
import { readStoredChoices, writeStoredArray } from "../app/storage.ts";
import { getAssetSrc } from "../asset-paths.ts";
import type { DLC } from "../types/DLC.ts";
import { DLC_ICONS, DLC_LABELS, DLCS } from "../types/DLC.ts";
import { updateAreaFilterOptions } from "./area-filter.ts";
import { initDropdown } from "./dropdown.ts";

const getDLCDropdownButton = lazyHTMLElement("dlc-dropdown-button");
const getDLCDropdownMenu = lazyHTMLElement("dlc-dropdown-menu");

/** Created when the dropdown is initialized. */
const checkboxes = new Map<DLC, HTMLInputElement>();

let dlcFilter: readonly DLC[] = DLCS;

export function initDLCDropdown(): void {
  const dlcDropdownMenu = getDLCDropdownMenu();
  initDropdown(getDLCDropdownButton(), dlcDropdownMenu);

  dlcFilter = readStoredChoices("dlcFilter", DLCS) ?? DLCS;
  for (const dlc of DLCS) {
    const checkbox = createElement("input", "");
    checkbox.type = "checkbox";
    checkbox.checked = dlcFilter.includes(dlc);
    checkbox.addEventListener("change", onChange);
    checkboxes.set(dlc, checkbox);
    const icon = createImage(getAssetSrc(DLC_ICONS[dlc]), "dlc-icon");
    dlcDropdownMenu.append(
      createElement("label", "", checkbox, icon, DLC_LABELS[dlc]),
    );
  }
}

function onChange() {
  setDLCFilter(DLCS.filter((dlc) => checkboxes.get(dlc)?.checked === true));
  requestRender();
}

function setDLCFilter(dlcs: readonly DLC[]) {
  dlcFilter = dlcs;
  writeStoredArray("dlcFilter", dlcs);
  updateAreaFilterOptions(dlcs);
}

/** The DLCs whose checkbox is checked. The array only changes when the filter does. */
export function getDLCFilter(): readonly DLC[] {
  return dlcFilter;
}

/**
 * Checks the DLCs that the game version of a save has, and unchecks the others. This does not
 * render anything, so it must be called before the save is shown.
 *
 * A save that is only read again keeps what the user chose, unless the game was updated to a
 * version with other DLCs since then.
 */
export function matchDLCFilterToSave(
  { context }: LoadedSave,
  isNewFile: boolean,
): void {
  const { version } = context.saveData.playerData;
  if (version === undefined) {
    return;
  }

  const saveDLCs = getDLCsOfVersion(version);
  const previousDLCs = readStoredChoices("saveDLCs", DLCS);
  const isUnchanged =
    previousDLCs !== undefined
    && DLCS.every(
      (dlc) => previousDLCs.includes(dlc) === saveDLCs.includes(dlc),
    );
  if (!isNewFile && isUnchanged) {
    return;
  }

  writeStoredArray("saveDLCs", saveDLCs);
  setDLCFilter(saveDLCs);
  for (const [dlc, checkbox] of checkboxes) {
    checkbox.checked = saveDLCs.includes(dlc);
  }
}
