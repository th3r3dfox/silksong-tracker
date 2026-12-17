// Prints the analysis of a save file without opening the browser, for checking flags against the
// game files. Usage: npm run analyze -- <save.dat | save.json> [--missing] [--json]

import { isObject } from "complete-common";
import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { analyzeSave } from "../src/analysis/analyze-save.ts";
import { CATEGORY_GROUPS, getManualKey } from "../src/analysis/items.ts";
import { decodeSilksongSave } from "../src/save-decoder.ts";
import { parseSilksongSave } from "../src/save-parser.ts";

const STATUS_LABELS = {
  done: "[x]",
  inProgress: "[~]",
  missing: "[ ]",
} as const;

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    json: { type: "boolean", default: false },
    missing: { type: "boolean", default: false },
  },
});

const [filePath] = positionals;
if (filePath === undefined || positionals.length > 1) {
  console.error(
    "Usage: npm run analyze -- <save.dat | save.json> [--missing] [--json]",
  );
  process.exit(1);
}

const fileContents = fs.readFileSync(filePath);
const rawSave: unknown =
  path.extname(filePath).toLowerCase() === ".json"
    ? JSON.parse(fileContents.toString("utf8"))
    : decodeSilksongSave(new Uint8Array(fileContents).buffer);

if (!isObject(rawSave) || (await parseSilksongSave(rawSave)) === undefined) {
  console.error(`Not a valid Silksong save file: ${filePath}`);
  process.exit(1);
}

const analysis = analyzeSave(rawSave);

if (values.json) {
  console.log(JSON.stringify(analysis, undefined, 2));
  process.exit(0);
}

const { mode, stats } = analysis;
if (stats !== undefined) {
  const hours = Math.floor(stats.playTimeSeconds / 3600);
  const minutes = Math.floor((stats.playTimeSeconds % 3600) / 60);
  console.log(
    `Mode: ${mode}, completion: ${stats.completionPercent}%, play time: ${hours}h ${minutes}m, rosaries: ${stats.rosaries}, shell shards: ${stats.shellShards}`,
  );
}

for (const { title, categories } of CATEGORY_GROUPS) {
  console.log(`\n== ${title} ==`);

  for (const category of categories) {
    const items = category.items.filter(
      (item) => item.mode === undefined || item.mode === mode,
    );
    const results = items.map((item) => ({
      item,
      result: analysis.items[getManualKey(item)],
    }));
    const obtained = results.filter(
      ({ result }) => result?.countsAsObtained === true,
    ).length;

    console.log(`\n${category.label} (${obtained}/${items.length})`);

    for (const { item, result } of results) {
      const status = result?.status ?? "missing";
      if (values.missing && status === "done") {
        continue;
      }

      const value =
        typeof result?.value === "number" || typeof result?.value === "string"
          ? ` = ${result.value}`
          : "";
      console.log(
        `  ${STATUS_LABELS[status]} ${item.label} (${item.type}:${item.id})${value}`,
      );
    }
  }
}
