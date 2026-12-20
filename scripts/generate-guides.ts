// Builds static guide pages (one per category) and the sitemap into "dist", so that search engines
// can index the item data without running the app. Runs after "vite build".

import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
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

function writeDistFile(relativePath: string, content: string) {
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
  const options = {
    cssVersion: createHash("sha256")
      .update(fs.readFileSync(GUIDE_CSS_PATH))
      .digest("hex")
      .slice(0, 8),
  };

  for (const guide of guides) {
    writeDistFile(
      path.join("guides", guide.slug, "index.html"),
      renderGuide(guide, guides, options),
    );
  }
  writeDistFile(
    path.join("guides", "index.html"),
    renderIndex(guides, options),
  );
  writeDistFile("sitemap.xml", renderSitemap(guides));

  console.log(`Generated ${guides.length} guide pages.`);
}

main();
