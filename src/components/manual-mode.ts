import { lazyHTMLElement } from "../app/elements.ts";
import { refreshProgress } from "../app/events.ts";
import { copySaveProgressToMarks, setManualMode } from "../app/manual-marks.ts";
import { showToast } from "../app/utils.ts";
import { initStoredCheckbox } from "./stored-checkbox.ts";

const getManualModeCheckbox = lazyHTMLElement("manual-mode", HTMLInputElement);

export function initManualMode(): void {
  initStoredCheckbox(getManualModeCheckbox(), "manualMode", onChange);
  applyManualMode();
}

function applyManualMode() {
  const { checked } = getManualModeCheckbox();
  setManualMode(checked);
  document.body.classList.toggle("manual-mode", checked);
}

function onChange() {
  applyManualMode();

  if (getManualModeCheckbox().checked) {
    showToast(
      copySaveProgressToMarks()
        ? "Manual tracking on. Your save progress was copied over."
        : "Manual tracking on. Click an item to mark it as collected.",
    );
  }

  refreshProgress();
}
