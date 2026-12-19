import { getHTMLElementOfType } from "../app/elements.ts";
import { refreshProgress } from "../app/events.ts";
import { copySaveProgressToMarks, setManualMode } from "../app/manual-marks.ts";
import { showToast } from "../app/utils.ts";
import { initStoredCheckbox } from "./stored-checkbox.ts";

const LOCAL_STORAGE_KEY = "manualMode";

const manualModeCheckbox = getHTMLElementOfType(
  "manual-mode",
  HTMLInputElement,
);

export function initManualMode(): void {
  initStoredCheckbox(manualModeCheckbox, LOCAL_STORAGE_KEY, onChange);
  applyManualMode();
}

function applyManualMode() {
  setManualMode(manualModeCheckbox.checked);
  document.body.classList.toggle("manual-mode", manualModeCheckbox.checked);
}

function onChange() {
  applyManualMode();

  if (manualModeCheckbox.checked) {
    showToast(
      copySaveProgressToMarks()
        ? "Manual tracking on. Your save progress was copied over."
        : "Manual tracking on. Click an item to mark it as collected.",
    );
  }

  refreshProgress();
}
