import {
  assertObject,
  assertString,
  includes,
  isArray,
  isASCII,
  isFirstLetterCapitalized,
  isObject,
  ReadonlyMap,
  ReadonlySet,
} from "complete-common";
import { getFilePathsInDirectory, lintCommands, readFile } from "complete-node";
import { globby } from "globby";
import path from "node:path";
import { PurgeCSS } from "purgecss";
import { z } from "zod";
import { ALL_ITEMS, getItemKey } from "../src/analysis/items.ts";
import { dataFileSchema } from "../src/types/Category.ts";
import type { Item } from "../src/types/Item.ts";
import { getGeneratedSchema, SCHEMA_PATH } from "./data-schema.ts";

const REPO_ROOT = path.resolve(import.meta.dirname, "..");

/**
 * In general, we want to keep non-standard characters out of the codebase. Only certain files are
 * allowed to have non-ASCII characters.
 */
const ALLOWED_UNICODE_MAP = new ReadonlyMap<string, readonly string[]>([
  ["index.html", ["\u{2715}"]],
  ["overview.md", ["\u{2502}", "\u{251C}", "\u{2514}", "\u{2500}"]],
  ["WhatDidIPickUp.cs", ["\u{2019}"]],
]);

/**
 * Item properties that only change how an item is shown or counted, not which save state it reads.
 * Every other property must match between items that share a key.
 */
const DISPLAY_PROPERTIES = new ReadonlySet<string>([
  "act",
  "area",
  "completionPercent",
  "cost",
  "description",
  "group",
  "hornetDescription",
  "icon",
  "label",
  "link",
  "map",
  "mapCategory",
  "mapViewer",
  "missable",
  "mode",
  "obtain",
  "use",
]);

const PLACEHOLDER_ICON = "icons/placeholder.png";

async function getDataJSONFilePaths(): Promise<readonly string[]> {
  const dataPath = path.join(REPO_ROOT, "src", "data");
  const filePaths = await getFilePathsInDirectory(dataPath);

  return filePaths.filter(
    (filePath) =>
      filePath.endsWith(".json") && !filePath.endsWith(".schema.json"),
  );
}

async function checkForIllegalCharacters() {
  const ignoredExtensions = [
    "dll",
    "otf",
    "png",
    "svg",
    "ttf",
    "webp",
    "woff2",
  ];
  const ignoredExtensionsGlob = ignoredExtensions.map(
    (extension) => `**/*.${extension}`,
  );
  const filePaths = await globby("**", {
    absolute: true,
    cwd: REPO_ROOT,
    gitignore: true,
    ignore: ignoredExtensionsGlob,
  });

  const fileInfos = await Promise.all(
    filePaths.map(async (filePath) => ({
      fileContents: await readFile(filePath),
      filePath,
    })),
  );

  for (const fileInfo of fileInfos) {
    const { fileContents, filePath } = fileInfo;

    if (isASCII(fileContents)) {
      continue;
    }

    const fileName = path.basename(filePath);
    const allowedEmoji = ALLOWED_UNICODE_MAP.get(fileName) ?? [];
    for (const character of fileContents) {
      if (!isASCII(character) && !includes(allowedEmoji, character)) {
        throw new Error(
          `The character of "${character}" is not allowed in file "${filePath}". Please remove it. Alternatively, if this character is needed, add it to the unicode whitelist in the "lint.ts" file.`,
        );
      }
    }
  }
}

async function checkDataSchemaIsUpToDate() {
  const current: unknown = JSON.parse(await readFile(SCHEMA_PATH));
  const generated: unknown = JSON.parse(getGeneratedSchema());
  if (JSON.stringify(current) !== JSON.stringify(generated)) {
    throw new Error(
      'The data schema is out of date. Run "npm run generate-schema".',
    );
  }
}

/** The types come from "monaco-editor", but the editor that runs is downloaded by the loader. */
async function checkMonacoVersion() {
  const nodeModules = path.join(REPO_ROOT, "node_modules");
  const [packageText, loaderConfig] = await Promise.all([
    readFile(path.join(nodeModules, "monaco-editor", "package.json")),
    readFile(
      path.join(
        nodeModules,
        "@monaco-editor",
        "loader",
        "lib",
        "es",
        "config",
        "index.js",
      ),
    ),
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

async function checkForUnusedCSS(
  cssGlob: string,
  contentGlobs: readonly string[],
) {
  // The files are joined, since a variable can be used in another file than the one that sets it.
  const cssFilePaths = await globby(cssGlob, {
    absolute: true,
    cwd: REPO_ROOT,
  });
  const cssFiles = await Promise.all(
    cssFilePaths.map(async (cssFilePath) => await readFile(cssFilePath)),
  );
  const css = cssFiles.join("\n");

  const purgeCSS = new PurgeCSS();
  const results = await purgeCSS.purge({
    content: contentGlobs.map((glob) => path.join(REPO_ROOT, glob)),
    css: [{ raw: css }],
    keyframes: true,
    rejected: true,
    variables: true,
    safelist: {
      // Classes that the code builds from a prefix, e.g. `act-${item.act}`.
      standard: [/^act-\d$/v],
    },
    skippedContentGlobs: [path.join(REPO_ROOT, "src", "**", "*.test.ts")],
  });

  const unused = results.flatMap((result) => [
    ...(result.rejected ?? []),
    // PurgeCSS only reports selectors, so removed keyframes and variables are found by comparing
    // the purged CSS with the original.
    ...css
      .matchAll(/@keyframes\s+(?<name>[\w\-]+)/gv)
      .map((match) => `@keyframes ${match.groups?.["name"] ?? ""}`)
      .filter((keyframes) => !result.css.includes(keyframes)),
    ...css
      .matchAll(/(?<name>--[a-z][\w\-]*):/giv)
      .map((match) => match.groups?.["name"] ?? "")
      .filter((variable) => !result.css.includes(`${variable}:`)),
  ]);
  if (unused.length > 0) {
    throw new Error(
      `Unused CSS selectors, keyframes or variables: ${unused.join(", ")}`,
    );
  }
}

/** The browser shows a placeholder for a missing icon, so it would not be noticed otherwise. */
async function checkItemImages() {
  const publicPath = path.join(REPO_ROOT, "public");
  const filePaths = await globby("assets/**", { cwd: publicPath });
  const publicFiles = new ReadonlySet(filePaths);

  const missing = new Set<string>();
  for (const item of ALL_ITEMS) {
    const { icon, mapViewer } = item;
    if (icon === PLACEHOLDER_ICON) {
      throw new Error(
        `Item "${getItemKey(item)}" uses the placeholder icon, which is only for icons that fail to load. Please add a real icon for it.`,
      );
    }

    for (const src of [`assets/${icon}`, mapViewer?.src]) {
      if (src !== undefined && !publicFiles.has(src)) {
        missing.add(src);
      }
    }
  }

  if (missing.size > 0) {
    throw new Error(
      `Images of items that do not exist in "public": ${[...missing].join(", ")}`,
    );
  }
}

async function checkJSONFiles() {
  const jsonFilePaths = await getDataJSONFilePaths();

  const dataFiles = await Promise.all(
    jsonFilePaths.map(async (jsonFilePath) => {
      const json: unknown = JSON.parse(await readFile(jsonFilePath));
      assertObject(json, `A JSON file was not an object: ${jsonFilePath}`);
      checkRecursive(json, jsonFilePath, []);

      const result = dataFileSchema.safeParse(json);
      if (!result.success) {
        throw new Error(
          `File "${jsonFilePath}" does not match the data schema:\n${z.prettifyError(result.error)}`,
        );
      }

      const items = result.data.categories.flatMap(
        (category) => category.items,
      );
      checkUniqueItemIDs(items, jsonFilePath);

      return {
        filePath: jsonFilePath,
        items,
      };
    }),
  );

  checkSharedItemKeys(dataFiles);
}

/**
 * Items with the same type and ID share their manual tracking mark, so when they appear in more
 * than one file, they must track the same thing.
 */
function checkSharedItemKeys(
  dataFiles: ReadonlyArray<{
    readonly filePath: string;
    readonly items: readonly Item[];
  }>,
) {
  const trackingByKey = new Map<
    string,
    { filePath: string; tracking: string }
  >();

  for (const { filePath, items } of dataFiles) {
    for (const item of items) {
      const key = getItemKey(item);
      const tracking = JSON.stringify(
        Object.entries(item)
          .filter(([property]) => !DISPLAY_PROPERTIES.has(property))
          .toSorted(([a], [b]) => a.localeCompare(b)),
      );
      const existing = trackingByKey.get(key);
      if (existing === undefined) {
        trackingByKey.set(key, {
          filePath,
          tracking,
        });
      } else if (existing.tracking !== tracking) {
        throw new Error(
          `Item "${key}" in file "${filePath}" tracks something different than the item with the same type and ID in file "${existing.filePath}".`,
        );
      }
    }
  }
}

/**
 * Item IDs only need to be unique within a file, since the same boss is listed in both the bosses
 * file and the journal file.
 */
function checkUniqueItemIDs(items: readonly Item[], filePath: string) {
  const seenIDs = new Set<string>();
  for (const { id } of items) {
    if (seenIDs.has(id)) {
      throw new Error(`Duplicate item ID "${id}" in file "${filePath}".`);
    }
    seenIDs.add(id);
  }
}

function checkRecursive(
  value: unknown,
  filePath: string,
  propertyPath: ReadonlyArray<string | number>,
) {
  const pathString = propertyPath.length > 0 ? propertyPath.join(".") : "root";

  if (typeof value === "string") {
    if (value !== value.trim()) {
      throw new Error(
        `Property "${pathString}" has leading or trailing whitespace in file "${filePath}": ${value}`,
      );
    }

    // Some IDs in the game have a double space.
    if (value.includes("  ") && propertyPath.at(-1) !== "flag") {
      throw new Error(
        `Property "${pathString}" has a double space in file "${filePath}": ${value}`,
      );
    }
  } else if (isArray(value)) {
    for (const [i, element] of value.entries()) {
      checkRecursive(element, filePath, [...propertyPath, i]);
    }
  } else if (isObject(value)) {
    for (const [key, val] of Object.entries(value)) {
      if (key !== key.trim()) {
        throw new Error(
          `Key "${pathString}" has leading or trailing whitespace in file "${filePath}": ${key}`,
        );
      }

      if (key.includes("-")) {
        throw new Error(
          `Key "${pathString}" has a hyphen in file "${filePath}": ${key}`,
        );
      }

      if (isFirstLetterCapitalized(key)) {
        throw new Error(
          `Key "${pathString}" starts with a capital letter in file "${filePath}": ${key}`,
        );
      }

      if (key === "description") {
        assertString(
          val,
          `A "description" property is not a string in file: ${filePath}`,
        );
        if (!val.endsWith(".") && !val.endsWith(".)") && !val.endsWith("?")) {
          throw new Error(
            `Property "${pathString}" does not end with a period in file "${filePath}": ${val}`,
          );
        }
      }

      checkRecursive(val, filePath, [...propertyPath, key]);
    }
  }
}

await lintCommands(import.meta.dirname, [
  // Use TypeScript to type-check the code.
  "tsc --noEmit",
  "tsc --noEmit --project ./scripts/tsconfig.json",

  // Use ESLint to lint the code.
  // - "--max-warnings 0" makes warnings fail, since we set all ESLint errors to warnings.
  "eslint --max-warnings 0 .",
  "eslint --max-warnings 0 --config eslint.config.json.mjs src/data/*.json",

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
  ["check for illegal characters", checkForIllegalCharacters()],

  // Ensure that the JSON files match the data schema and adhere to certain quality standards.
  // eslint-disable-next-line unicorn/prefer-top-level-await
  ["check JSON files", checkJSONFiles()],

  // Ensure that the icon and the map of every item exist.
  // eslint-disable-next-line unicorn/prefer-top-level-await
  ["check item images", checkItemImages()],

  // Ensure that the CSS does not contain selectors that nothing uses.
  [
    "check for unused CSS",
    // eslint-disable-next-line unicorn/prefer-top-level-await
    checkForUnusedCSS("src/styles/*.css", ["index.html", "src/**/*.ts"]),
  ],
  [
    "check for unused guide CSS",
    // eslint-disable-next-line unicorn/prefer-top-level-await
    checkForUnusedCSS("public/assets/css/guide.css", [
      "scripts/render-guides.ts",
    ]),
  ],

  // Ensure that the generated data schema matches the zod schema.
  // eslint-disable-next-line unicorn/prefer-top-level-await
  ["check that the data schema is up to date", checkDataSchemaIsUpToDate()],

  // Ensure that the Monaco types match the version of the editor that is used at runtime.
  // eslint-disable-next-line unicorn/prefer-top-level-await
  ["check the Monaco version", checkMonacoVersion()],
]);
