import { AREAS } from "../analysis/areas.ts";
import { createElement, lazyHTMLElement } from "../app/elements.ts";
import { requestRender } from "../app/events.ts";
import { readStoredChoice, writeStoredString } from "../app/storage.ts";

const getAreaFilterSelect = lazyHTMLElement("area-filter", HTMLSelectElement);

export function initAreaFilter(): void {
  const areaFilter = getAreaFilterSelect();
  for (const area of AREAS) {
    const option = createElement("option", "", area);
    option.value = area;
    areaFilter.append(option);
  }

  areaFilter.value = readStoredChoice("areaFilter", AREAS) ?? "";

  areaFilter.addEventListener("change", () => {
    writeStoredString("areaFilter", areaFilter.value);
    requestRender();
  });
}

/** Returns undefined when every area is shown. */
export function getAreaFilter(): string | undefined {
  const { value } = getAreaFilterSelect();
  return value === "" ? undefined : value;
}
