import type { SaveAnalysis } from "../analysis/analyze-save.ts";
import { getManualAnalysis, isManualMode } from "./manual-marks.ts";
import { getLoadedSave } from "./save-store.ts";

/**
 * The analysis to render: the manual marks in manual mode, otherwise the loaded save. Undefined
 * when there is no progress to show.
 */
export function getActiveAnalysis(): SaveAnalysis | undefined {
  return isManualMode() ? getManualAnalysis() : getLoadedSave()?.analysis;
}
