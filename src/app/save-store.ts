import type { ReadonlyRecord } from "complete-common";
import type { SaveAnalysis } from "../analysis/analyze-save.ts";
import type { SaveContext } from "../analysis/save-context.ts";

export interface LoadedSave {
  /** The decoded save file, for the Raw Save tab. */
  readonly rawSave: ReadonlyRecord<string, unknown>;
  /** The indexed save, for the reachability logic. */
  readonly context: SaveContext;
  /** What everything else reads. */
  readonly analysis: SaveAnalysis;
}

let loadedSave: LoadedSave | undefined;

export function getLoadedSave(): LoadedSave | undefined {
  return loadedSave;
}

export function setLoadedSave(save: LoadedSave | undefined): void {
  loadedSave = save;
}
