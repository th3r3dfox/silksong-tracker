import { readFile } from "complete-node";
import { globby } from "globby";
import path from "node:path";
import { PurgeCSS } from "purgecss";
import { REPO_ROOT } from "./constants.ts";

function getKeyframeNames(css: string): readonly string[] {
  return css
    .matchAll(/@keyframes\s+(?<name>[\w\-]+)/gv)
    .map((match) => match.groups?.["name"] ?? "")
    .toArray();
}

/** Throws if the CSS has selectors, keyframes or variables that nothing uses. */
export async function checkForUnusedCSS(
  cssGlob: string,
  contentGlobs: readonly string[],
): Promise<void> {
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

  const unused = results.flatMap((result) => {
    const keptKeyframes = new Set(getKeyframeNames(result.css));
    return [
      ...(result.rejected ?? []),
      // PurgeCSS only reports selectors, so removed keyframes and variables are found by comparing
      // the purged CSS with the original.
      ...getKeyframeNames(css)
        .filter((name) => !keptKeyframes.has(name))
        .map((name) => `@keyframes ${name}`),
      ...css
        .matchAll(/(?<name>--[a-z][\w\-]*):/giv)
        .map((match) => match.groups?.["name"] ?? "")
        .filter((variable) => !result.css.includes(`${variable}:`)),
    ];
  });
  if (unused.length > 0) {
    throw new Error(
      `Unused CSS selectors, keyframes or variables: ${unused.join(", ")}`,
    );
  }
}
