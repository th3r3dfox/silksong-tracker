import { includes } from "complete-common";
import { AREAS } from "../analysis/areas.ts";
import { createElement, getHTMLElementOfType } from "../app/elements.ts";
import { requestRender } from "../app/events.ts";
import { readStoredString, writeStoredString } from "../app/storage.ts";

const areaFilter = getHTMLElementOfType("area-filter", HTMLSelectElement);

export function initAreaFilter(): void {
  for (const area of AREAS) {
    const option = createElement("option", "", area);
    option.value = area;
    areaFilter.append(option);
  }

  areaFilter.value = getStoredArea() ?? "";

  areaFilter.addEventListener("change", () => {
    writeStoredString("areaFilter", areaFilter.value);
    requestRender();
  });
}

/** Returns undefined when every area is shown. */
export function getAreaFilter(): string | undefined {
  return areaFilter.value === "" ? undefined : areaFilter.value;
}

function getStoredArea(): string | undefined {
  const area = readStoredString("areaFilter");
  return area !== undefined && includes(AREAS, area) ? area : undefined;
}
