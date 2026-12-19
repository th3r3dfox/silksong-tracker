// Builds static guide pages (one per category) and the sitemap into "dist", so that search engines
// can index the item data without running the app. Runs after "vite build".

import fs from "node:fs";
import path from "node:path";
import { REPO_ROOT } from "./constants.ts";
import { getGuides } from "./guides.ts";
import { renderGuide, renderIndex, renderSitemap } from "./render-guides.ts";

const DIST_DIR = path.join(REPO_ROOT, "dist");

function writeFile(relativePath: string, content: string) {
  const filePath = path.join(DIST_DIR, relativePath);
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, content);
}

function main() {
  if (!fs.existsSync(DIST_DIR)) {
    throw new Error(
      'The "dist" directory does not exist. Run "vite build" first.',
    );
  }

  const guides = getGuides();

  for (const guide of guides) {
    writeFile(
      path.join("guides", guide.slug, "index.html"),
      renderGuide(guide, guides),
    );
  }
  writeFile(path.join("guides", "index.html"), renderIndex(guides));
  writeFile("sitemap.xml", renderSitemap(guides));

  console.log(`Generated ${guides.length} guide pages.`);
}

main();
