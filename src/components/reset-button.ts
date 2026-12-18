import { getHTMLElementOfType } from "../elements.ts";
import { onProgressChanged, refreshProgress } from "../events.ts";
import {
  clearManualItems,
  hasManualMarks,
  isManualMode,
} from "../manual-marks.ts";
import { getSaveAnalysis } from "../save-store.ts";
import { showToast } from "../utils.ts";
import { clearSaveFile } from "./save-file-watcher.ts";

const clearDataBtn = getHTMLElementOfType("clear-data-btn", HTMLButtonElement);

const ENABLED_TITLE = "Reset all data";
const DISABLED_TITLE = "Nothing to reset";

/** Must be called after the manual mode is initialized, so that the first state is correct. */
export function initResetButton(): void {
  clearDataBtn.addEventListener("click", onClick);
  onProgressChanged(updateResetButton);
  updateResetButton();
}

function hasSomethingToReset(): boolean {
  return isManualMode() ? hasManualMarks() : getSaveAnalysis() !== undefined;
}

function updateResetButton() {
  const enabled = hasSomethingToReset();
  clearDataBtn.disabled = !enabled;
  clearDataBtn.title = enabled ? ENABLED_TITLE : DISABLED_TITLE;
}

function onClick(event: MouseEvent) {
  event.preventDefault();

  if (isManualMode()) {
    // eslint-disable-next-line no-alert
    const confirmed = globalThis.confirm(
      "Unmark every item you marked by hand? This cannot be undone.",
    );
    if (confirmed) {
      clearManualItems();
      refreshProgress();
      showToast("Manual progress cleared.");
    }
    return;
  }

  clearSaveFile();
}
