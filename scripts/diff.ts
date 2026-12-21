// Compares two save files and prints what changed between them, for example over a play session or
// a single action when looking for an unknown flag. Usage: npm run diff -- <before> <after>
// [--flags] [--json]

import { analyzeSaveData } from "../src/analysis/analyze-save.ts";
import { diffAnalyses, diffRawFlags } from "../src/analysis/diff.ts";
import { parseCommandLine, runScript } from "./cli.ts";
import { formatChanges } from "./format-save.ts";
import { loadSave } from "./load-save.ts";

const USAGE = "Usage: npm run diff -- <before> <after> [--flags] [--json]";

function main() {
  const { positionals, values } = parseCommandLine(USAGE, 2, {
    flags: {
      default: false,
      type: "boolean",
    },
    json: {
      default: false,
      type: "boolean",
    },
  });
  const [beforePath, afterPath] = positionals;

  const beforeFile = loadSave(beforePath);
  const afterFile = loadSave(afterPath);

  const itemChanges = diffAnalyses(
    analyzeSaveData(beforeFile.save).analysis,
    analyzeSaveData(afterFile.save).analysis,
  );
  const flagChanges = values.flags
    ? diffRawFlags(beforeFile.rawSave, afterFile.rawSave)
    : undefined;

  console.log(
    values.json
      ? JSON.stringify(
          {
            flags: flagChanges ?? [],
            items: itemChanges,
          },
          undefined,
          2,
        )
      : formatChanges(itemChanges, flagChanges),
  );
}

await runScript(main);
