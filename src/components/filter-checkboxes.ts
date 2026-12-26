import { requestRender } from "../app/events.ts";
import { storedCheckbox } from "./stored-checkbox.ts";

const showOnlyMissing = storedCheckbox("show-only-missing", "showOnlyMissing");
const showOnlyCompletion = storedCheckbox(
  "show-only-completion",
  "showOnlyCompletion",
);
const showSpoilers = storedCheckbox("show-spoilers", "showSpoilers");

export const isShowOnlyMissing = showOnlyMissing.isChecked;
export const isShowOnlyCompletion = showOnlyCompletion.isChecked;
export const isShowSpoilers = showSpoilers.isChecked;

export function initFilterCheckboxes(): void {
  showOnlyMissing.init(requestRender);
  showOnlyCompletion.init(requestRender);
  showSpoilers.init(() => {
    updateSpoilersClass();
    requestRender();
  });
  updateSpoilersClass();
}

function updateSpoilersClass() {
  document.body.classList.toggle("spoilers-hidden", !isShowSpoilers());
}
