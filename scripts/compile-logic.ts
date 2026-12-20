/**
 * Compiles the item-randomizer logic of the Silksong Archipelago Randomizer
 * (https://github.com/Batatvideogames/silksong-archipelago-randomizer, MIT license) into the
 * compact form read by "src/analysis/reachability.ts".
 *
 * Usage: npm run compile-logic -- <path to APWorld/silksong/map_logic.json>
 *
 * Tricks and glitches (every "Technique" and the "Proficient" options) are forced off, so an item
 * only counts as reachable if it can be reached with plain movement.
 */

import { readFile } from "complete-node";
import path from "node:path";
import { parseArgs } from "node:util";
import { getItemScene, UNIQUE_ITEMS } from "../src/analysis/items.ts";
import { locationMapSchema } from "../src/analysis/logic-schema.ts";
import { runScript } from "./cli.ts";
import { REPO_ROOT } from "./constants.ts";
import { sortKeys, writeFormattedFile } from "./generated-files.ts";
import { compileLogic } from "./logic-compiler.ts";
import { sourceSchema } from "./logic-source.ts";

const LOGIC_DIR = path.join(REPO_ROOT, "src", "data", "logic");
const LOCATIONS_PATH = path.join(LOGIC_DIR, "locations.json");
const OUTPUT_PATH = path.join(LOGIC_DIR, "compiled.json");

const USAGE =
  "Usage: npm run compile-logic -- <path to APWorld/silksong/map_logic.json>";

function getTrackerScenes(): readonly string[] {
  return [
    ...new Set(
      UNIQUE_ITEMS.map((item) => getItemScene(item)).filter(
        (scene) => scene !== undefined,
      ),
    ),
  ].toSorted();
}

/** Escapes non-ASCII characters, so that the file passes the lint check for them. */
function escapeNonASCII(json: string): string {
  return json.replaceAll(
    /[^\t\n\r\u{20}-\u{7E}]/gv,
    (character) =>
      String.raw`\u${(character.codePointAt(0) ?? 0).toString(16).padStart(4, "0")}`,
  );
}

async function main() {
  const { positionals } = parseArgs({ allowPositionals: true });
  const [sourcePath] = positionals;
  if (sourcePath === undefined || positionals.length > 1) {
    throw new Error(USAGE);
  }

  const [sourceText, locationsText] = await Promise.all([
    readFile(sourcePath),
    readFile(LOCATIONS_PATH),
  ]);
  const source = sourceSchema.parse(JSON.parse(sourceText));
  const locationMap = locationMapSchema.parse(JSON.parse(locationsText));

  const { logic, unreachable } = compileLogic(
    source,
    locationMap,
    getTrackerScenes(),
  );
  console.log(
    `Left out because the logic cannot reach them with every item: ${unreachable.join(", ")}`,
  );

  const json = JSON.stringify(sortKeys(logic));
  await writeFormattedFile(OUTPUT_PATH, escapeNonASCII(json));
  console.log(
    `Wrote ${OUTPUT_PATH}: ${logic.leaves.length} leaves, ${logic.rules.length} nodes, ${Object.keys(logic.locations).length} locations, ${Object.keys(logic.rooms).length} rooms.`,
  );
}

await runScript(main);
