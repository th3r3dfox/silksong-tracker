// Compares two save files and prints what changed between them, for example over a play session or
// a single action when looking for an unknown flag. Usage: npm run diff -- <before> <after>
// [--flags] [--json]

import { parseArgs } from "node:util";
import { analyzeSave } from "../src/analysis/analyze-save.ts";
import { diffAnalyses, diffRawFlags } from "../src/analysis/diff.ts";
import type { ItemResult } from "../src/analysis/evaluate-item.ts";
import { ALL_ITEMS, getItemKey } from "../src/analysis/items.ts";
import { createSaveContext } from "../src/analysis/save-context.ts";
import { loadSave } from "./load-save.ts";

const USAGE = "Usage: npm run diff -- <before> <after> [--flags] [--json]";

const { values, positionals } = parseArgs({
  options: {
    flags: {
      default: false,
      type: "boolean",
    },
    json: {
      default: false,
      type: "boolean",
    },
  },
  allowPositionals: true,
});

const [beforePath, afterPath] = positionals;
if (
  beforePath === undefined
  || afterPath === undefined
  || positionals.length > 2
) {
  console.error(USAGE);
  process.exit(1);
}

const beforeFile = loadSave(beforePath);
const afterFile = loadSave(afterPath);

const itemChanges = diffAnalyses(
  analyzeSave(createSaveContext(beforeFile.save)),
  analyzeSave(createSaveContext(afterFile.save)),
);
const flagChanges = values.flags
  ? diffRawFlags(beforeFile.rawSave, afterFile.rawSave)
  : [];

const itemsByKey = new Map(ALL_ITEMS.map((item) => [getItemKey(item), item]));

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

function printChanges() {
  console.log(`Items changed: ${itemChanges.length}`);
  for (const { key, before, after } of itemChanges) {
    const item = itemsByKey.get(key);
    const name =
      item === undefined ? key : `${item.label} (${item.type}:${item.id})`;
    console.log(`  ${name}: ${formatResult(before)} -> ${formatResult(after)}`);
  }

  if (!values.flags) {
    return;
  }

  console.log(`\nRaw values changed: ${flagChanges.length}`);
  for (const { key, before, after } of flagChanges) {
    console.log(`  ${key}: ${formatValue(before)} -> ${formatValue(after)}`);
  }
}

if (values.json) {
  console.log(
    JSON.stringify(
      {
        flags: flagChanges,
        items: itemChanges,
      },
      undefined,
      2,
    ),
  );
} else {
  printChanges();
}
