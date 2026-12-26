// The text output of the "analyze" and "diff" scripts.

import type { SaveAnalysis } from "../src/analysis/analyze-save.ts";
import { getCategoryView } from "../src/analysis/category.ts";
import type { Change } from "../src/analysis/diff.ts";
import type { ItemResult } from "../src/analysis/evaluate-item.ts";
import {
  CATEGORY_GROUPS,
  getItemKey,
  ITEMS_BY_KEY,
} from "../src/analysis/items.ts";
import { formatPlayTime } from "../src/strings.ts";
import { ACTS } from "../src/types/Act.ts";
import { DLCS } from "../src/types/DLC.ts";

const STATUS_LABELS = {
  done: "[x]",
  inProgress: "[~]",
  missing: "[ ]",
} as const;

/** Lists every item with its status, by category, after the mode and stats of the save. */
export function formatAnalysis(
  analysis: SaveAnalysis,
  missingOnly: boolean,
): string {
  const lines: string[] = [];

  const { mode, stats } = analysis;
  if (stats !== undefined) {
    lines.push(
      `Mode: ${mode}, completion: ${stats.completionPercent}%, play time: ${formatPlayTime(stats.playTimeSeconds)}, rosaries: ${stats.rosaries}, shell shards: ${stats.shellShards}`,
    );
  }

  for (const { categories, title } of CATEGORY_GROUPS) {
    lines.push(`\n== ${title} ==`);

    for (const category of categories) {
      const { cards, obtained, total } = getCategoryView(
        analysis,
        category.items,
        {
          acts: ACTS,
          dlcs: DLCS,
          showMissingOnly: false,
        },
      );

      lines.push(`\n${category.label} (${obtained}/${total})`);

      for (const { item, result } of cards) {
        if (missingOnly && result.status === "done") {
          continue;
        }

        const value = result.value === undefined ? "" : ` = ${result.value}`;
        lines.push(
          `  ${STATUS_LABELS[result.status]} ${item.label} (${getItemKey(item)})${value}`,
        );
      }
    }
  }

  return lines.join("\n");
}

function formatResult(result: ItemResult | undefined): string {
  if (result === undefined) {
    return "absent";
  }

  const { value, secrets, status } = result;
  const parts: string[] = [status];
  if (value !== undefined) {
    parts.push(`value ${value}`);
  }
  if (secrets.length > 0) {
    const found = secrets.filter((secret) => secret.found).length;
    parts.push(`secrets ${found}/${secrets.length}`);
  }

  return parts.join(", ");
}

function formatValue(value: unknown): string {
  return value === undefined ? "absent" : JSON.stringify(value);
}

/** Lists the changed items, then the changed raw values if they were compared. */
export function formatChanges(
  itemChanges: ReadonlyArray<Change<ItemResult>>,
  flagChanges: ReadonlyArray<Change<unknown>> | undefined,
): string {
  const lines = [`Items changed: ${itemChanges.length}`];
  for (const { key, before, after } of itemChanges) {
    const item = ITEMS_BY_KEY.get(key);
    const name = item === undefined ? key : `${item.label} (${key})`;
    lines.push(`  ${name}: ${formatResult(before)} -> ${formatResult(after)}`);
  }

  if (flagChanges !== undefined) {
    lines.push(`\nRaw values changed: ${flagChanges.length}`);
    for (const { key, before, after } of flagChanges) {
      lines.push(`  ${key}: ${formatValue(before)} -> ${formatValue(after)}`);
    }
  }

  return lines.join("\n");
}
