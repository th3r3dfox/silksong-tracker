import type { DLC } from "../types/DLC.ts";
import { DLC_MINIMUM_VERSIONS, DLCS } from "../types/DLC.ts";
import type { Item } from "../types/Item.ts";

/** Compares versions such as "1.0.30000", where each part is a number. */
function isVersionAtLeast(version: string, minimum: string): boolean {
  return version.localeCompare(minimum, "en", { numeric: true }) >= 0;
}

/** The DLCs that a version of the game has. */
export function getDLCsOfVersion(version: string): readonly DLC[] {
  return DLCS.filter((dlc) =>
    isVersionAtLeast(version, DLC_MINIMUM_VERSIONS[dlc]),
  );
}

/** Whether an item is part of the base game or of one of the DLCs. */
export function matchesDLCs(item: Item, dlcs: readonly DLC[]): boolean {
  return item.dlc === undefined || dlcs.includes(item.dlc);
}
