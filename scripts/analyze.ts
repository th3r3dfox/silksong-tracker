// Prints the analysis of a save file without opening the browser, for checking flags against the
// game files. Usage: npm run analyze -- <save.dat | save.json> [--missing] [--json]

import { analyzeSaveData } from "../src/analysis/analyze-save.ts";
import { parseCommandLine, runScript } from "./cli.ts";
import { formatAnalysis } from "./format-save.ts";
import { loadSave } from "./load-save.ts";

const USAGE =
  "Usage: npm run analyze -- <save.dat | save.json> [--missing] [--json]";

function main() {
  const { positionals, values } = parseCommandLine(USAGE, 1, {
    json: {
      default: false,
      type: "boolean",
    },
    missing: {
      default: false,
      type: "boolean",
    },
  });
  const [filePath] = positionals;

  const { analysis } = analyzeSaveData(loadSave(filePath).save);
  console.log(
    values.json
      ? JSON.stringify(analysis, undefined, 2)
      : formatAnalysis(analysis, values.missing),
  );
}

await runScript(main);
