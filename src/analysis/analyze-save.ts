import type { ReadonlyRecord } from "complete-common";
import { includes } from "complete-common";
import type { SilksongSave } from "../save-parser.ts";
import type { Item } from "../types/Item.ts";
import type { Mode } from "../types/Mode.ts";
import type { ItemStatusResult } from "./get-result.ts";
import { getItemResult } from "./get-result.ts";
import { getSaveDataValue, getSecretAreas } from "./get-value.ts";
import { collectAllItems, getManualKey } from "./items.ts";
import { getSaveFileFlags } from "./save-flags.ts";

export interface ItemResult extends ItemStatusResult {
  /** Raw value for display: kill count, upgrade level, quest state. */
  readonly value: unknown;
  readonly secrets: ReadonlyArray<{
    readonly id: string;
    readonly found: boolean;
  }>;
}

interface SaveStats {
  readonly completionPercent: number;
  readonly playTimeSeconds: number;
  readonly rosaries: number;
  readonly shellShards: number;
}

export interface SaveAnalysis {
  /** Undefined when the analysis comes from manual marks without a loaded save. */
  readonly mode: Mode | undefined;
  readonly stats: SaveStats | undefined;
  /** Keyed by `getManualKey`. */
  readonly items: ReadonlyRecord<string, ItemResult>;
}

const STEEL_SOUL_MODES = [1, 2, 3, "On", "Dead"] as const;

function getResult(
  item: Item,
  saveData: SilksongSave | undefined,
  saveDataFlags: ReadonlyRecord<string, unknown> | undefined,
): ItemResult {
  const value = getSaveDataValue(saveData, saveDataFlags, item);
  return {
    value,
    ...getItemResult(item, value, saveData, saveDataFlags),
    secrets: getSecretAreas(item, saveDataFlags),
  };
}

/** The result shown for an item before any save is loaded. */
export function getResultWithoutSave(item: Item): ItemResult {
  return getResult(item, undefined, undefined);
}

/**
 * Analyzes a decoded save file. It must have passed `parseSilksongSave`; the raw object is used
 * because the parsed one drops the flags that the schema does not list.
 */
export function analyzeSave(
  rawSave: ReadonlyRecord<string, unknown>,
): SaveAnalysis {
  const saveData = rawSave as unknown as SilksongSave;
  const saveDataFlags = getSaveFileFlags(rawSave);
  const { playerData } = saveData;

  const items: Record<string, ItemResult> = {};
  for (const item of collectAllItems()) {
    items[getManualKey(item)] ??= getResult(item, saveData, saveDataFlags);
  }

  return {
    mode: includes(STEEL_SOUL_MODES, playerData.permadeathMode)
      ? "steel"
      : "normal",
    stats: {
      completionPercent: playerData.completionPercentage,
      playTimeSeconds: playerData.playTime,
      rosaries: playerData.geo,
      shellShards: playerData.ShellShards,
    },
    items,
  };
}

function getManualResult(
  marked: boolean,
  saveResult: ItemResult | undefined,
): ItemResult {
  return {
    value: undefined,
    secrets: saveResult?.secrets ?? [],
    status: marked ? "done" : "missing",
    countsAsObtained: marked,
  };
}

/** Builds the analysis for manual mode, where the marked items are done and the rest missing. */
export function analyzeManualMarks(
  markedKeys: ReadonlySet<string>,
  saveAnalysis: SaveAnalysis | undefined,
): SaveAnalysis {
  const items: Record<string, ItemResult> = {};
  for (const item of collectAllItems()) {
    const key = getManualKey(item);
    items[key] ??= getManualResult(
      markedKeys.has(key),
      saveAnalysis?.items[key] ?? getResultWithoutSave(item),
    );
  }

  return {
    mode: saveAnalysis?.mode,
    stats: saveAnalysis?.stats,
    items,
  };
}

/** Returns a copy of a manual analysis with one item marked or unmarked. */
export function setManualMark(
  analysis: SaveAnalysis,
  key: string,
  marked: boolean,
): SaveAnalysis {
  const current = analysis.items[key];
  return {
    ...analysis,
    items: {
      ...analysis.items,
      [key]: getManualResult(marked, current),
    },
  };
}

/** Returns the keys of every item that counts as obtained. */
export function getObtainedItemKeys(analysis: SaveAnalysis): readonly string[] {
  return Object.entries(analysis.items)
    .filter(([, result]) => result.countsAsObtained)
    .map(([key]) => key);
}
