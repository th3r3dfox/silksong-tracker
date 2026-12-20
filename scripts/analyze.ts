// Prints the analysis of a save file without opening the browser, for checking flags against the
// game files. Usage: npm run analyze -- <save.dat | save.json> [--missing] [--json]

import { parseArgs } from "node:util";
import { analyzeSaveData } from "../src/analysis/analyze-save.ts";
import { runScript } from "./cli.ts";
import { formatAnalysis } from "./format-save.ts";
import { loadSave } from "./load-save.ts";

const USAGE =
  "Usage: npm run analyze -- <save.dat | save.json> [--missing] [--json]";

function main() {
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
    throw new Error(USAGE);
  }

  const { analysis } = analyzeSaveData(loadSave(filePath).save);
  console.log(
    values.json
      ? JSON.stringify(analysis, undefined, 2)
      : formatAnalysis(analysis, values.missing),
  );
}

await runScript(main);
