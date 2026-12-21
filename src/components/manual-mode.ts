import { refreshProgress } from "../app/events.ts";
import { copySaveProgressToMarks, setManualMode } from "../app/manual-marks.ts";
import { showToast } from "../app/toast.ts";
import { storedCheckbox } from "./stored-checkbox.ts";

const manualModeCheckbox = storedCheckbox("manual-mode", "manualMode");

export function initManualMode(): void {
  manualModeCheckbox.init(onChange);
  applyManualMode();
}

function applyManualMode() {
  const checked = manualModeCheckbox.isChecked();
  setManualMode(checked);
  document.body.classList.toggle("manual-mode", checked);
}

function onChange() {
  applyManualMode();

  if (manualModeCheckbox.isChecked()) {
    showToast(
      copySaveProgressToMarks()
        ? "Manual tracking on. Your save progress was copied over."
        : "Manual tracking on. Click an item to mark it as collected.",
    );
  }

  refreshProgress();
}
