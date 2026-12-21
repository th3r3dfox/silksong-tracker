import { lazyHTMLElement } from "../app/elements.ts";
import { onProgressChanged, refreshProgress } from "../app/events.ts";
import {
  clearManualItems,
  hasManualMarks,
  isManualMode,
} from "../app/manual-marks.ts";
import { getLoadedSave } from "../app/save-store.ts";
import { showToast } from "../app/toast.ts";
import { clearSaveFile } from "./save-file-watcher.ts";

const getResetButton = lazyHTMLElement("clear-data-btn", HTMLButtonElement);

const ENABLED_TITLE = "Reset all data";
const DISABLED_TITLE = "Nothing to reset";

/** Must be called after the manual mode is initialized, so that the first state is correct. */
export function initResetButton(): void {
  getResetButton().addEventListener("click", onClick);
  onProgressChanged(updateResetButton);
  updateResetButton();
}

function hasSomethingToReset(): boolean {
  return isManualMode() ? hasManualMarks() : getLoadedSave() !== undefined;
}

function updateResetButton() {
  const enabled = hasSomethingToReset();
  const resetButton = getResetButton();
  resetButton.disabled = !enabled;
  resetButton.title = enabled ? ENABLED_TITLE : DISABLED_TITLE;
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
