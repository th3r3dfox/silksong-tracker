import type { ReadonlyRecord } from "complete-common";
import type { SaveAnalysis } from "./analysis/analyze-save.ts";

let loadedSaveData: ReadonlyRecord<string, unknown> | undefined;
let loadedSaveAnalysis: SaveAnalysis | undefined;

/** The decoded save file, for the Raw Save tab. Everything else reads `getSaveAnalysis`. */
export function getSaveData(): ReadonlyRecord<string, unknown> | undefined {
  return loadedSaveData;
}

export function getSaveAnalysis(): SaveAnalysis | undefined {
  return loadedSaveAnalysis;
}

export function setLoadedSave(
  saveData: ReadonlyRecord<string, unknown>,
  analysis: SaveAnalysis,
): void {
  loadedSaveData = saveData;
  loadedSaveAnalysis = analysis;
}

export function clearLoadedSave(): void {
  loadedSaveData = undefined;
  loadedSaveAnalysis = undefined;
}
