import {
  assertObject,
  assertString,
  includes,
  isArray,
  isASCII,
  isFirstLetterCapitalized,
  isObject,
  ReadonlyMap,
} from "complete-common";
import { getFilePathsInDirectory, lintCommands, readFile } from "complete-node";
import { globby } from "globby";
import path from "node:path";
import { PurgeCSS } from "purgecss";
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

async function getDataJSONFilePaths(): Promise<readonly string[]> {
  const dataPath = path.join(REPO_ROOT, "src", "data");
  const filePaths = await getFilePathsInDirectory(dataPath);

  return filePaths.filter(
    (filePath) =>
      filePath.endsWith(".json") && !filePath.endsWith(".schema.json"),
  );
}

const CHECK_JSON_SCHEMA_COMMANDS: readonly string[] = await (async () => {
  const jsonFilePaths = await getDataJSONFilePaths();

  return jsonFilePaths.map(
    (jsonFilePath) =>
      `ajv validate -c ajv-formats -d ${jsonFilePath} -s ${SCHEMA_PATH}`,
  );
})();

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

async function checkForUnusedCSS() {
  const cssPath = path.join(REPO_ROOT, "public", "assets", "css", "style.css");
  const purgeCSS = new PurgeCSS();
  const results = await purgeCSS.purge({
    content: ["index.html", "src/**/*.ts", "scripts/**/*.ts"].map((glob) =>
      path.join(REPO_ROOT, glob),
    ),
    css: [cssPath],
    keyframes: true,
    rejected: true,
    variables: true,
    safelist: {
      // Classes that the code builds from a prefix, e.g. `act-${item.act}`.
      standard: [/^act-\d$/v],
    },
    skippedContentGlobs: [path.join(REPO_ROOT, "src", "**", "*.test.ts")],
  });

  const css = await readFile(cssPath);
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

async function checkJSONFiles() {
  const jsonFilePaths = await getDataJSONFilePaths();

  const fileChecks = jsonFilePaths.map(async (jsonFilePath) => {
    const fileContents = await readFile(jsonFilePath);
    const json: unknown = JSON.parse(fileContents);
    assertObject(json, `A JSON file was not an object: ${jsonFilePath}`);
    checkRecursive(json, jsonFilePath, []);
    checkUniqueItemIDs(json, jsonFilePath);
  });

  await Promise.all(fileChecks);
  await checkSharedItemKeys(jsonFilePaths);
}

/**
 * Items with the same type and ID share their manual tracking mark, so when they appear in more
 * than one file, they must track the same thing.
 */
async function checkSharedItemKeys(jsonFilePaths: readonly string[]) {
  const trackingByKey = new Map<
    string,
    { filePath: string; tracking: string }
  >();

  for (const jsonFilePath of jsonFilePaths) {
    // eslint-disable-next-line no-await-in-loop
    const json: unknown = JSON.parse(await readFile(jsonFilePath));
    if (!isObject(json)) {
      continue;
    }

    const { categories } = json;
    if (!isArray(categories)) {
      continue;
    }

    for (const category of categories) {
      if (!isObject(category)) {
        continue;
      }

      const { items } = category;
      if (!isArray(items)) {
        continue;
      }

      for (const item of items) {
        if (!isObject(item)) {
          continue;
        }

        const key = `${String(item["type"])}:${String(item["id"])}`;
        const tracking = JSON.stringify([
          item["flag"],
          item["flags"],
          item["scene"],
          item["required"],
          item["maximum"],
          item["anyOf"],
        ]);
        const existing = trackingByKey.get(key);
        if (existing === undefined) {
          trackingByKey.set(key, {
            filePath: jsonFilePath,
            tracking,
          });
        } else if (existing.tracking !== tracking) {
          throw new Error(
            `Item "${key}" in file "${jsonFilePath}" tracks something different than the item with the same type and ID in file "${existing.filePath}".`,
          );
        }
      }
    }
  }
}

/**
 * Item IDs only need to be unique within a file, since the same boss is listed in both the bosses
 * file and the journal file.
 */
function checkUniqueItemIDs(
  json: Readonly<Record<string, unknown>>,
  filePath: string,
) {
  const { categories } = json;
  if (!isArray(categories)) {
    return;
  }

  const seenIDs = new Set<string>();
  for (const category of categories) {
    if (!isObject(category)) {
      continue;
    }

    const { items } = category;
    if (!isArray(items)) {
      continue;
    }

    for (const item of items) {
      if (!isObject(item) || typeof item["id"] !== "string") {
        continue;
      }

      const { id } = item;
      if (seenIDs.has(id)) {
        throw new Error(`Duplicate item ID "${id}" in file "${filePath}".`);
      }
      seenIDs.add(id);
    }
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

    if (value.includes("  ")) {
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
  "stylelint ./public/assets/css/style.css",

  // Ensure that the JSON files satisfy their schemas.
  ...CHECK_JSON_SCHEMA_COMMANDS,

  // Ensure that certain characters do not appear in any files.
  // eslint-disable-next-line unicorn/prefer-top-level-await
  ["check for illegal characters", checkForIllegalCharacters()],

  // Ensure that the JSON files adhere to certain quality standards.
  // eslint-disable-next-line unicorn/prefer-top-level-await
  ["check JSON files", checkJSONFiles()],

  // Ensure that the CSS does not contain selectors that nothing uses.
  // eslint-disable-next-line unicorn/prefer-top-level-await
  ["check for unused CSS", checkForUnusedCSS()],

  // Ensure that the generated data schema matches the zod schema.
  // eslint-disable-next-line unicorn/prefer-top-level-await
  ["check that the data schema is up to date", checkDataSchemaIsUpToDate()],
]);
