import { includes, isASCII, ReadonlyMap } from "complete-common";
import type { LintCommand } from "complete-node";
import { isFile, lintCommands, readFile } from "complete-node";
import { globby } from "globby";
import path from "node:path";
import { z } from "zod";
import { checkForUnusedCSS } from "./check-css.ts";
import { checkItemImages, checkJSONFiles } from "./check-item-data.ts";
import { REPO_ROOT } from "./constants.ts";
import { checkDataSchemaIsUpToDate } from "./data-schema.ts";

/**
 * In general, we want to keep non-standard characters out of the codebase. Only certain files are
 * allowed to have non-ASCII characters. The keys are paths from the root of the repository.
 */
const ALLOWED_UNICODE_MAP = new ReadonlyMap<string, readonly string[]>([
  ["index.html", ["\u{2715}"]],
  ["docs/overview.md", ["\u{2502}", "\u{251C}", "\u{2514}", "\u{2500}"]],
]);

async function checkForIllegalCharacters() {
  const ignoredExtensions = ["dll", "png", "webp", "woff2"];
  const ignoredExtensionsGlob = ignoredExtensions.map(
    (extension) => `**/*.${extension}`,
  );
  const filePaths = await globby("**", {
    cwd: REPO_ROOT,
    gitignore: true,
    ignore: ignoredExtensionsGlob,
  });

  const fileInfos = await Promise.all(
    filePaths.map(async (filePath) => ({
      fileContents: await readFile(path.join(REPO_ROOT, filePath)),
      filePath,
    })),
  );

  for (const fileInfo of fileInfos) {
    const { fileContents, filePath } = fileInfo;

    if (isASCII(fileContents)) {
      continue;
    }

    const allowedCharacters = ALLOWED_UNICODE_MAP.get(filePath) ?? [];
    for (const character of fileContents) {
      if (!isASCII(character) && !includes(allowedCharacters, character)) {
        throw new Error(
          `The character of "${character}" is not allowed in file "${filePath}". Please remove it. Alternatively, if this character is needed, add it to the unicode whitelist in the "lint.ts" file.`,
        );
      }
    }
  }
}

/** The types come from "monaco-editor", but the editor that runs is downloaded by the loader. */
async function checkMonacoVersion() {
  const nodeModules = path.join(REPO_ROOT, "node_modules");

  // This file is not part of the public API of the loader, so it may move in a new version.
  const loaderConfigPath = path.join(
    nodeModules,
    "@monaco-editor",
    "loader",
    "lib",
    "es",
    "config",
    "index.js",
  );
  if (!(await isFile(loaderConfigPath))) {
    throw new Error(
      `Failed to find the URL that "@monaco-editor/loader" downloads the editor from, since "${loaderConfigPath}" does not exist. Update "checkMonacoVersion" in the "lint.ts" file for the new version of the loader.`,
    );
  }

  const [packageText, loaderConfig] = await Promise.all([
    readFile(path.join(nodeModules, "monaco-editor", "package.json")),
    readFile(loaderConfigPath),
  ]);
  const { version } = z
    .object({ version: z.string() })
    .parse(JSON.parse(packageText));
  if (!loaderConfig.includes(`/monaco-editor@${version}/`)) {
    throw new Error(
      `The installed version of "monaco-editor" (${version}) is not the one that "@monaco-editor/loader" downloads.`,
    );
  }
}

/**
 * The checks start before "lintCommands" awaits them, so a check that fails early would crash the
 * script with an unhandled rejection instead of being reported with the others. Handling the
 * rejection here does not hide it from "lintCommands", which awaits the same promise.
 */
function check(name: string, promise: Promise<void>): LintCommand {
  // eslint-disable-next-line unicorn/prefer-await
  promise.catch(() => undefined);
  return [name, promise];
}

await lintCommands(import.meta.dirname, [
  // Use TypeScript to type-check the code.
  "tsc --noEmit",
  "tsc --noEmit --project ./scripts/tsconfig.json",

  // Use ESLint to lint the code.
  // - "--max-warnings 0" makes warnings fail, since we set all ESLint errors to warnings.
  "eslint --max-warnings 0 .",
  "eslint --max-warnings 0 --config eslint.config.json.mjs src/data/*.json src/data/logic/*.json",

  // Use Prettier to check formatting.
  // - "--log-level=warn" makes it only output errors.
  "prettier --log-level=warn --check .",

  // Use Knip to check for unused files, exports, and dependencies.
  // - "--treat-config-hints-as-errors" - Exit with non-zero code (1) if there are any configuration
  //   hints.
  "knip --treat-config-hints-as-errors",

  // Use stylelint to lint the CSS.
  "stylelint ./src/styles/*.css ./public/assets/css/*.css",

  // Ensure that certain characters do not appear in any files.
  // eslint-disable-next-line unicorn/prefer-top-level-await
  check("check for illegal characters", checkForIllegalCharacters()),

  // Ensure that the JSON files match the data schema and adhere to certain quality standards.
  check("check JSON files", checkJSONFiles()),

  // Ensure that the icon of every item and the world maps exist.
  check("check item images", checkItemImages()),

  // Ensure that the CSS does not contain selectors that nothing uses.
  check(
    "check for unused CSS",
    checkForUnusedCSS("{src/styles/*.css,public/assets/css/tokens.css}", [
      "index.html",
      "src/**/*.ts",
    ]),
  ),
  check(
    "check for unused guide CSS",
    checkForUnusedCSS("public/assets/css/guide.css", [
      "scripts/render-guides.ts",
    ]),
  ),

  // Ensure that the generated data schema matches the zod schema.
  check(
    "check that the data schema is up to date",
    checkDataSchemaIsUpToDate(),
  ),

  // Ensure that the Monaco types match the version of the editor that is used at runtime.
  // eslint-disable-next-line unicorn/prefer-top-level-await
  check("check the Monaco version", checkMonacoVersion()),
]);
