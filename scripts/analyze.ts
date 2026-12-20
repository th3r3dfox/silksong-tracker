// Prints the analysis of a save file without opening the browser, for checking flags against the
// game files. Usage: npm run analyze -- <save.dat | save.json> [--missing] [--json]

import { parseArgs } from "node:util";
import { analyzeSave } from "../src/analysis/analyze-save.ts";
import { getCategoryView } from "../src/analysis/category.ts";
import { CATEGORY_GROUPS, getItemKey } from "../src/analysis/items.ts";
import { createSaveContext } from "../src/analysis/save-context.ts";
import { formatPlayTime } from "../src/strings.ts";
import { ACTS } from "../src/types/Act.ts";
import { loadSave } from "./load-save.ts";

const STATUS_LABELS = {
  done: "[x]",
  inProgress: "[~]",
  missing: "[ ]",
} as const;

const { values, positionals } = parseArgs({
  options: {
    json: {
      default: false,
      type: "boolean",
    },
    missing: {
      default: false,
      type: "boolean",
    },
  },
  allowPositionals: true,
});

const [filePath] = positionals;
if (filePath === undefined || positionals.length > 1) {
  console.error(
    "Usage: npm run analyze -- <save.dat | save.json> [--missing] [--json]",
  );
  process.exit(1);
}

const { save } = loadSave(filePath);
const analysis = analyzeSave(createSaveContext(save));

function printAnalysis() {
  const { mode, stats } = analysis;
  if (stats !== undefined) {
    console.log(
      `Mode: ${mode}, completion: ${stats.completionPercent}%, play time: ${formatPlayTime(stats.playTimeSeconds)}, rosaries: ${stats.rosaries}, shell shards: ${stats.shellShards}`,
    );
  }

  for (const { categories, title } of CATEGORY_GROUPS) {
    console.log(`\n== ${title} ==`);

    for (const category of categories) {
      const { cards, obtained, total } = getCategoryView(
        analysis,
        category.items,
        {
          acts: ACTS,
          showMissingOnly: false,
        },
      );

      console.log(`\n${category.label} (${obtained}/${total})`);

      for (const { item, result } of cards) {
        if (values.missing && result.status === "done") {
          continue;
        }

        const value = result.value === undefined ? "" : ` = ${result.value}`;
        console.log(
          `  ${STATUS_LABELS[result.status]} ${item.label} (${getItemKey(item)})${value}`,
        );
      }
    }
  }
}

if (values.json) {
  console.log(JSON.stringify(analysis, undefined, 2));
} else {
  printAnalysis();
}
