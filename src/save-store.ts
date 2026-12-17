import type { SilksongSave } from "./save-parser.ts";
import type { Mode } from "./types/Mode.ts";

let currentLoadedSaveData: SilksongSave | undefined;
let currentLoadedSaveDataMode: Mode = "normal";
let currentLoadedSaveDataFlags: Readonly<Record<string, unknown>> | undefined;

export function getSaveData(): SilksongSave | undefined {
  return currentLoadedSaveData;
}

export function getSaveDataMode(): Mode {
  return currentLoadedSaveDataMode;
}

export function getSaveDataFlags():
  | Readonly<Record<string, unknown>>
  | undefined {
  return currentLoadedSaveDataFlags;
}

export function setLoadedSave(
  saveData: SilksongSave,
  saveDataFlags: Readonly<Record<string, unknown>>,
  mode: Mode,
): void {
  currentLoadedSaveData = saveData;
  currentLoadedSaveDataFlags = saveDataFlags;
  currentLoadedSaveDataMode = mode;
}

export function clearLoadedSave(): void {
  currentLoadedSaveData = undefined;
  currentLoadedSaveDataFlags = undefined;
  currentLoadedSaveDataMode = "normal";
}
