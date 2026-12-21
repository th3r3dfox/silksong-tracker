// Builds static guide pages (one per category) and the sitemap into "dist", so that search engines
// can index the item data without running the app. Runs after "vite build".

import { isDirectory, makeDirectory, readFile, writeFile } from "complete-node";
import { createHash } from "node:crypto";
import path from "node:path";
import { runScript } from "./cli.ts";
import { REPO_ROOT } from "./constants.ts";
import { getGuides } from "./guides.ts";
import { renderGuide, renderIndex, renderSitemap } from "./render-guides.ts";

const DIST_DIR = path.join(REPO_ROOT, "dist");
const GUIDE_CSS_PATH = path.join(
  REPO_ROOT,
  "public",
  "assets",
  "css",
  "guide.css",
);

async function writeDistFile(relativePath: string, content: string) {
  const filePath = path.join(DIST_DIR, relativePath);
  await makeDirectory(path.dirname(filePath));
  await writeFile(filePath, content);
}

async function main() {
  if (!(await isDirectory(DIST_DIR))) {
    throw new Error(
      'The "dist" directory does not exist. Run "vite build" first.',
    );
  }

  const guides = getGuides();
  const options = {
    cssVersion: createHash("sha256")
      .update(await readFile(GUIDE_CSS_PATH))
      .digest("hex")
      .slice(0, 8),
  };

  await Promise.all([
    ...guides.map(async (guide) => {
      await writeDistFile(
        path.join("guides", guide.slug, "index.html"),
        renderGuide(guide, guides, options),
      );
    }),
    writeDistFile(
      path.join("guides", "index.html"),
      renderIndex(guides, options),
    ),
    writeDistFile("sitemap.xml", renderSitemap(guides)),
  ]);

  console.log(`Generated ${guides.length} guide pages.`);
}

await runScript(main);
