import { includes } from "complete-common";
import { AREAS } from "../analysis/areas.ts";
import { getHTMLElementOfType } from "../elements.ts";
import { renderActiveTab } from "../render-tab.ts";

const areaFilter = getHTMLElementOfType("area-filter", HTMLSelectElement);

const LOCAL_STORAGE_KEY = "areaFilter";

export function initAreaFilter(): void {
  for (const area of AREAS) {
    const option = document.createElement("option");
    option.value = area;
    option.textContent = area;
    areaFilter.append(option);
  }

  areaFilter.value = getAreaFilter() ?? "";

  areaFilter.addEventListener("change", () => {
    localStorage.setItem(LOCAL_STORAGE_KEY, areaFilter.value);
    renderActiveTab();
  });
}

/** Returns undefined when every area is shown. */
export function getAreaFilter(): string | undefined {
  const area = localStorage.getItem(LOCAL_STORAGE_KEY);
  return area !== null && includes(AREAS, area) ? area : undefined;
}
