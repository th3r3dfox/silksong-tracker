import type { ReadonlyRecord } from "complete-common";
import { isArray } from "complete-common";
import type { SilksongSave } from "../save-parser.ts";
import type { Item } from "../types/Item.ts";
import type { Mode } from "../types/Mode.ts";
import type { ItemResult } from "./evaluate-item.ts";
import { doneIf, evaluateItem } from "./evaluate-item.ts";
import { getItemKey, UNIQUE_ITEMS } from "./items.ts";
import type { SaveContext } from "./save-context.ts";
import {
  createSaveContext,
  getPlayerValue,
  getSaveMode,
  toNumber,
} from "./save-context.ts";

interface SaveStats {
  readonly completionPercent: number;
  readonly playTimeSeconds: number;
  readonly rosaries: number;
  readonly shellShards: number;
  /** What the Craws have left in the Crawbell. Undefined until it is installed. */
  readonly crawbell:
    { readonly rosaries: number; readonly shellShards: number } | undefined;
}

export interface SaveAnalysis {
  /** Undefined when the analysis comes from manual marks without a loaded save. */
  readonly mode: Mode | undefined;
  readonly stats: SaveStats | undefined;
  /** Keyed by `getItemKey`. */
  readonly items: ReadonlyRecord<string, ItemResult>;
}

/** The result of every item before any save is loaded, which never changes. */
const resultsWithoutSave = new Map<Item, ItemResult>();

/** The result of an item in an analysis, or its result before any save is loaded. */
export function getItemResultIn(
  analysis: SaveAnalysis | undefined,
  item: Item,
): ItemResult {
  const result = analysis?.items[getItemKey(item)];
  if (result !== undefined) {
    return result;
  }

  let resultWithoutSave = resultsWithoutSave.get(item);
  if (resultWithoutSave === undefined) {
    resultWithoutSave = evaluateItem(item, undefined);
    resultsWithoutSave.set(item, resultWithoutSave);
  }
  return resultWithoutSave;
}

export function isKeyObtained(
  items: SaveAnalysis["items"],
  key: string,
): boolean {
  return items[key]?.countsAsObtained === true;
}

export function isObtainedIn(
  analysis: SaveAnalysis | undefined,
  item: Item,
): boolean {
  return (
    analysis !== undefined && isKeyObtained(analysis.items, getItemKey(item))
  );
}

/** Items for one game mode are only shown when a save of that mode is loaded, or no save is. */
export function matchesMode(
  analysis: SaveAnalysis | undefined,
  item: Item,
): boolean {
  const saveMode = analysis?.mode;
  return (
    item.mode === undefined || saveMode === undefined || item.mode === saveMode
  );
}

/** The result of every item, keyed by `getItemKey`. */
function getItemResults(
  getResult: (item: Item, key: string) => ItemResult,
): SaveAnalysis["items"] {
  const items: Record<string, ItemResult> = {};
  for (const item of UNIQUE_ITEMS) {
    const key = getItemKey(item);
    items[key] = getResult(item, key);
  }

  return items;
}

function getCrawbellContents(save: SaveContext): SaveStats["crawbell"] {
  if (getPlayerValue(save, "CrawbellInstalled") !== true) {
    return undefined;
  }

  const currency = getPlayerValue(save, "CrawbellCurrency");
  const [rosaries, shellShards]: readonly unknown[] = isArray(currency)
    ? currency
    : [];
  return {
    rosaries: toNumber(rosaries),
    shellShards: toNumber(shellShards),
  };
}

function analyzeSave(save: SaveContext): SaveAnalysis {
  const { playerData } = save.saveData;

  return {
    mode: getSaveMode(save),
    stats: {
      completionPercent: playerData.completionPercentage,
      playTimeSeconds: playerData.playTime,
      rosaries: playerData.geo,
      shellShards: playerData.ShellShards,
      crawbell: getCrawbellContents(save),
    },
    items: getItemResults((item) => evaluateItem(item, save)),
  };
}

/** Indexes a save, then analyzes it. */
export function analyzeSaveData(saveData: SilksongSave): {
  readonly context: SaveContext;
  readonly analysis: SaveAnalysis;
} {
  const context = createSaveContext(saveData);
  return {
    context,
    analysis: analyzeSave(context),
  };
}

/** Manual marks only replace the status, so the secret areas still come from the save. */
function getManualResult(
  marked: boolean,
  secrets: ItemResult["secrets"],
): ItemResult {
  return {
    ...doneIf(marked),
    value: undefined,
    secrets,
  };
}

/** Builds the analysis for manual mode, where the marked items are done and the rest missing. */
export function analyzeManualMarks(
  markedKeys: ReadonlySet<string>,
  saveAnalysis: SaveAnalysis | undefined,
): SaveAnalysis {
  return {
    mode: saveAnalysis?.mode,
    stats: saveAnalysis?.stats,
    items: getItemResults((item, key) =>
      getManualResult(
        markedKeys.has(key),
        getItemResultIn(saveAnalysis, item).secrets,
      ),
    ),
  };
}

/** Returns a copy of a manual analysis with one item marked or unmarked. */
export function setManualMark(
  analysis: SaveAnalysis,
  key: string,
  marked: boolean,
): SaveAnalysis {
  return {
    ...analysis,
    items: {
      ...analysis.items,
      [key]: getManualResult(marked, analysis.items[key]?.secrets ?? []),
    },
  };
}

/** Returns the keys of every item that counts as obtained. */
export function getObtainedItemKeys(analysis: SaveAnalysis): readonly string[] {
  return Object.entries(analysis.items)
    .filter(([, result]) => result.countsAsObtained)
    .map(([key]) => key);
}
