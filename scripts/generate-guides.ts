// Builds static guide pages (one per category) and the sitemap into "dist", so that search engines
// can index the item data without running the app. Runs after "vite build".

import { ReadonlySet } from "complete-common";
import fs from "node:fs";
import path from "node:path";
import { DATA_FILES } from "../src/analysis/items.ts";
import {
  formatPercent,
  getCategoryCompletion,
  getItemCompletionPercent,
} from "../src/completion.ts";
import { BASE_PATH } from "../src/constants.ts";
import { escapeHTML } from "../src/strings.ts";
import type { Category } from "../src/types/Category.ts";
import type { Item } from "../src/types/Item.ts";

type DataFileName = keyof typeof DATA_FILES;

interface Guide {
  readonly slug: string;
  readonly label: string;
  readonly section: string;
  readonly description: string;
  readonly title?: string;
  readonly completionTotal?: number;
  readonly groups: ReadonlyArray<{
    readonly label: string;
    readonly items: readonly Item[];
  }>;
}

const SITE_URL = `https://th3r3dfox.github.io${BASE_PATH}`;
const MIN_ITEMS = 3;

// Categories that are not a list of things to find in the world.
const EXCLUDED_CATEGORIES = new ReadonlySet<string>(["Materium"]);

// Names that match what players search for better than the internal category names.
const LABEL_OVERRIDES: ReadonlyMap<string, string> = new Map([
  ["Cylinder", "Psalm Cylinders"],
  ["Silkeater", "Silkeaters"],
  ["Silk Spools", "Spool Fragments"],
]);

const MODE_TAGS: ReadonlyMap<string, string> = new Map([
  ["normal", "Not in Steel Soul"],
  ["steel", "Steel Soul only"],
]);

const ROOT_DIR = path.resolve(import.meta.dirname, "..");
const DIST_DIR = path.join(ROOT_DIR, "dist");

const ACT_NAMES: ReadonlyMap<number, string> = new Map([
  [1, "Act I"],
  [2, "Act II"],
  [3, "Act III"],
]);

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replaceAll("'", "")
    .replaceAll(/[^\da-z]+/gv, "-")
    .replaceAll(/^-|-$/gv, "");
}

/** The completion tag shown on each item that counts towards the in-game percentage. */
const completionTags = new Map<Item, string>();

/** Stores the completion tag of each item and returns the category total, if it counts at all. */
function registerCompletion(category: Category): number | undefined {
  if (category.completionPercent === undefined) {
    return undefined;
  }

  for (const item of category.items) {
    const percent = getItemCompletionPercent(category, item);
    if (percent !== undefined && percent > 0) {
      completionTags.set(item, `+${formatPercent(percent)} completion`);
    }
  }

  return getCategoryCompletion(category, category.items, () => false).total;
}

function getScene(item: Item): string | undefined {
  return "scene" in item ? item.scene : undefined;
}

function getSceneAreas(): ReadonlyMap<string, string> {
  const areas = new Map<string, string>();
  for (const category of DATA_FILES.scenes) {
    for (const item of category.items) {
      const scene = getScene(item);
      if (scene !== undefined) {
        areas.set(scene, category.label);
      }
    }
  }
  return areas;
}

function singleCategoryGuides(
  fileName: DataFileName,
  section: string,
): readonly Guide[] {
  return DATA_FILES[fileName]
    .filter((category) => !EXCLUDED_CATEGORIES.has(category.label))
    .map((category) => {
      const label = LABEL_OVERRIDES.get(category.label) ?? category.label;
      return {
        completionTotal: registerCompletion(category),
        description: category.description,
        groups: [
          {
            items: category.items,
            label: "",
          },
        ],
        label,
        section,
        slug: slugify(label),
      };
    })
    .filter((guide) => countItems(guide) >= MIN_ITEMS);
}

function mergedGuide(
  fileName: DataFileName,
  label: string,
  section: string,
  description: string,
): Guide {
  return {
    slug: slugify(label),
    label,
    section,
    description,
    groups: DATA_FILES[fileName].map((category) => ({
      items: category.items,
      label: category.label,
    })),
  };
}

function countItems(guide: Guide): number {
  return guide.groups.reduce((sum, group) => sum + group.items.length, 0);
}

function getGuides(): readonly Guide[] {
  const guides = [
    ...singleCategoryGuides("main", "Main Progress"),
    ...singleCategoryGuides("essentials", "Essential Items"),
    mergedGuide(
      "bosses",
      "Bosses",
      "Bosses and Enemies",
      "Every boss in Hollow Knight: Silksong, including the stronger variants you can fight later on.",
    ),
    {
      ...mergedGuide(
        "mini-bosses",
        "Mini-Bosses",
        "Bosses and Enemies",
        "Every Void Mass and every rare tough enemy you need to hunt down in Hollow Knight: Silksong.",
      ),
      title: "Silksong Void Masses and Mini-Bosses - All Locations",
    },
    mergedGuide(
      "wishes",
      "Wishes",
      "Wishes",
      "Every wish (quest) in Hollow Knight: Silksong, from the main story wishes to the ones posted on the Wish Boards.",
    ),
    mergedGuide(
      "journal",
      "Hunter's Journal Entries",
      "Hunter's Journal",
      "Every creature you can record in the Hunter's Journal, in the order they appear in the game.",
    ),
    ...singleCategoryGuides("completion", "Collectibles and World"),
  ];

  const seen = new Set<string>();
  return guides.filter((guide) => {
    if (seen.has(guide.slug)) {
      return false;
    }
    seen.add(guide.slug);
    return true;
  });
}

function pageTitle(guide: Guide): string {
  return (
    guide.title
    ?? `All ${countItems(guide)} ${guide.label} in Silksong - Locations and Checklist`
  );
}

function metaDescription(guide: Guide): string {
  const amount =
    guide.title === undefined ? `all ${countItems(guide)}` : "all the";
  return `Where to find ${amount} ${guide.label} in Hollow Knight: Silksong, sorted by act with locations and requirements. Upload your save to see which ones you are still missing.`;
}

function renderHead(
  title: string,
  description: string,
  url: string,
  jsonLD: readonly unknown[],
): string {
  const scripts = jsonLD
    .map(
      (data) =>
        `<script type="application/ld+json">${JSON.stringify(data).replaceAll("<", String.raw`\u003c`)}</script>`,
    )
    .join("\n    ");

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHTML(title)}</title>
    <meta name="description" content="${escapeHTML(description)}" />
    <link rel="canonical" href="${url}" />
    <meta name="theme-color" content="#0f0f10" />
    <link rel="icon" type="image/png" href="${BASE_PATH}/assets/misc/favicon.png" />
    <meta property="og:site_name" content="Silksong Tracker" />
    <meta property="og:title" content="${escapeHTML(title)}" />
    <meta property="og:description" content="${escapeHTML(description)}" />
    <meta property="og:image" content="${SITE_URL}/assets/misc/preview.png" />
    <meta property="og:type" content="article" />
    <meta property="og:url" content="${url}" />
    <meta name="twitter:card" content="summary_large_image" />
    <link rel="stylesheet" href="${BASE_PATH}/assets/css/guide.css?v=1" />
    ${scripts}
  </head>`;
}

function renderHeader(): string {
  return `<header class="guide-header">
      <a class="guide-logo" href="${BASE_PATH}/">
        <img src="${BASE_PATH}/assets/misc/favicon.png" width="40" height="40" alt="" />
        <span>Silksong Tracker</span>
      </a>
      <nav class="guide-nav">
        <a class="guide-nav-link" href="${BASE_PATH}/guides/">All guides</a>
        <a class="guide-btn" href="${BASE_PATH}/">Open the tracker</a>
      </nav>
    </header>`;
}

function renderFooter(): string {
  return `<footer class="guide-footer">
      <p>
        Item descriptions are based on the
        <a href="https://hollowknight.wiki" rel="noopener">Hollow Knight Wiki</a>
        and on testing by the Silksong Tracker community.
      </p>
      <p>
        Silksong Tracker is a free, non-commercial fan project and is not affiliated with Team Cherry.
      </p>
    </footer>`;
}

function renderItem(item: Item, areas: ReadonlyMap<string, string>): string {
  const scene = getScene(item);
  const area = scene === undefined ? undefined : areas.get(scene);
  const group = item.group?.trim() === "" ? undefined : item.group;
  const tags = [
    {
      className: "tag-gold",
      text: completionTags.get(item),
    },
    {
      className: "",
      text: ACT_NAMES.get(item.act),
    },
    {
      className: "",
      text: area,
    },
    {
      className: "",
      text:
        group === undefined ? undefined : `Only one ${group} can be obtained`,
    },
    {
      className: "",
      text: MODE_TAGS.get(item.mode ?? ""),
    },
    {
      className: "tag-warn",
      text: item.missable === true ? "Missable" : undefined,
    },
  ]
    .filter((tag) => tag.text !== undefined && tag.text !== "")
    .map(
      (tag) =>
        `<span class="tag${tag.className === "" ? "" : ` ${tag.className}`}">${escapeHTML(tag.text ?? "")}</span>`,
    )
    .join("");

  const icon = `<img src="${BASE_PATH}/assets/${escapeHTML(item.icon)}" width="48" height="48" alt="" loading="lazy" />`;

  const wikiLink = item.link.startsWith("https://hollowknight.wiki")
    ? ` <a class="wiki-link" href="${escapeHTML(item.link)}" rel="noopener">Wiki</a>`
    : "";

  return `<li class="guide-item">
            ${icon}
            <div>
              <h3>${escapeHTML(item.label)}</h3>
              <div class="tags">${tags}</div>
              <p>${escapeHTML(item.description ?? "")}${wikiLink}</p>
            </div>
          </li>`;
}

function renderGuide(
  guide: Guide,
  allGuides: readonly Guide[],
  areas: ReadonlyMap<string, string>,
): string {
  const url = `${SITE_URL}/guides/${guide.slug}/`;
  const title = pageTitle(guide);
  const description = metaDescription(guide);
  const allItems = guide.groups.flatMap((group) => group.items);
  const completionSentence =
    guide.completionTotal === undefined || guide.completionTotal === 0
      ? ""
      : ` Together they are worth ${formatPercent(guide.completionTotal)} of the in-game completion.`;

  const jsonLD = [
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        {
          "@type": "ListItem",
          item: `${SITE_URL}/`,
          name: "Silksong Tracker",
          position: 1,
        },
        {
          "@type": "ListItem",
          item: `${SITE_URL}/guides/`,
          name: "Guides",
          position: 2,
        },
        {
          "@type": "ListItem",
          item: url,
          name: guide.label,
          position: 3,
        },
      ],
    },
    {
      "@context": "https://schema.org",
      "@type": "ItemList",
      itemListElement: allItems.map((item, index) => ({
        "@type": "ListItem",
        name: item.label,
        position: index + 1,
      })),
      name: `${guide.label} in Hollow Knight: Silksong`,
      numberOfItems: allItems.length,
    },
  ];

  const groups = guide.groups
    .filter((group) => group.items.length > 0)
    .map((group) => {
      const heading =
        group.label === "" || guide.groups.length === 1
          ? ""
          : `<h2>${escapeHTML(group.label)} <span class="count">${group.items.length}</span></h2>\n        `;
      const items = group.items
        .map((item) => renderItem(item, areas))
        .join("\n          ");
      return `${heading}<ol class="guide-list">
          ${items}
        </ol>`;
    })
    .join("\n        ");

  const related = allGuides
    .filter(
      (other) => other.section === guide.section && other.slug !== guide.slug,
    )
    .map(
      (other) =>
        `<li><a href="${BASE_PATH}/guides/${other.slug}/">${escapeHTML(other.label)}</a></li>`,
    )
    .join("\n          ");

  const relatedBlock =
    related === ""
      ? ""
      : `<section class="guide-related">
        <h2>More ${escapeHTML(guide.section)} guides</h2>
        <ul>
          ${related}
        </ul>
      </section>`;

  return `${renderHead(title, description, url, jsonLD)}
  <body>
    ${renderHeader()}
    <main class="guide-main">
      <nav class="breadcrumb" aria-label="Breadcrumb">
        <a href="${BASE_PATH}/">Silksong Tracker</a> /
        <a href="${BASE_PATH}/guides/">Guides</a> /
        <span>${escapeHTML(guide.label)}</span>
      </nav>
      <h1>All ${escapeHTML(guide.label)} in Hollow Knight: Silksong</h1>
      <p class="guide-intro">
        ${escapeHTML(guide.description)} The list below has ${allItems.length} entries, in the same order the tracker uses.${completionSentence}
      </p>
      <div class="guide-cta">
        <p>
          Not sure which ones you already have? Upload your save file to the tracker, or tick
          them off by hand, and it will show only the ones you are missing.
        </p>
        <a class="guide-btn" href="${BASE_PATH}/">Check my save</a>
      </div>
      <p class="spoiler-note">This page contains spoilers for item names and locations.</p>
      <section>
        ${groups}
      </section>
      ${relatedBlock}
    </main>
    ${renderFooter()}
  </body>
</html>
`;
}

function renderIndex(guides: readonly Guide[]): string {
  const url = `${SITE_URL}/guides/`;
  const title = "Silksong Guides - Every Collectible, Boss and Upgrade";
  const description =
    "Checklists for every collectible in Hollow Knight: Silksong: mask shards, spool fragments, fleas, memory lockets, tools, crests, bosses, wishes and more, with locations.";

  const sections = [...new Set(guides.map((guide) => guide.section))]
    .map((section) => {
      const links = guides
        .filter((guide) => guide.section === section)
        .map(
          (guide) =>
            `<li><a href="${BASE_PATH}/guides/${guide.slug}/">${escapeHTML(guide.label)}</a> <span class="count">${countItems(guide)}</span></li>`,
        )
        .join("\n          ");
      return `<section class="guide-related">
        <h2>${escapeHTML(section)}</h2>
        <ul>
          ${links}
        </ul>
      </section>`;
    })
    .join("\n      ");

  const jsonLD = [
    {
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      isPartOf: {
        "@type": "WebSite",
        name: "Silksong Tracker",
        url: `${SITE_URL}/`,
      },
      name: title,
      url,
    },
  ];

  return `${renderHead(title, description, url, jsonLD)}
  <body>
    ${renderHeader()}
    <main class="guide-main">
      <h1>Hollow Knight: Silksong guides</h1>
      <p class="guide-intro">
        Full lists of everything you can collect, beat or unlock in Silksong, with where to find
        it and what you need to reach it. Each list comes from the same data the tracker uses to
        read your save.
      </p>
      <div class="guide-cta">
        <p>Want to know what is left in your own game? Upload your save and see it at a glance.</p>
        <a class="guide-btn" href="${BASE_PATH}/">Open the tracker</a>
      </div>
      ${sections}
    </main>
    ${renderFooter()}
  </body>
</html>
`;
}

function renderSitemap(guides: readonly Guide[]): string {
  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  const urls = [
    `${SITE_URL}/`,
    `${SITE_URL}/guides/`,
    ...guides.map((guide) => `${SITE_URL}/guides/${guide.slug}/`),
  ];
  const entries = urls
    .map(
      (url) =>
        `  <url>\n    <loc>${url}</loc>\n    <lastmod>${today}</lastmod>\n  </url>`,
    )
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries}
</urlset>
`;
}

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

  const areas = getSceneAreas();
  const guides = getGuides();

  for (const guide of guides) {
    writeFile(
      path.join("guides", guide.slug, "index.html"),
      renderGuide(guide, guides, areas),
    );
  }
  writeFile(path.join("guides", "index.html"), renderIndex(guides));
  writeFile("sitemap.xml", renderSitemap(guides));

  console.log(`Generated ${guides.length} guide pages.`);
}

main();
