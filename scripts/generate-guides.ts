// Builds static guide pages (one per category) and the sitemap into "dist", so that search engines
// can index the item data without running the app. Runs after "vite build".

import { ReadonlySet } from "complete-common";
import fs from "node:fs";
import path from "node:path";
import {
  formatPercent,
  getCategoryCompletion,
  getItemCompletionPercent,
} from "../src/completion.ts";
import { BASE_PATH } from "../src/constants.ts";

interface Item {
  act?: number;
  description?: string;
  icon?: string;
  label: string;
  link?: string;
  missable?: boolean;
  scene?: string;
  completionPercent?: number;
  group?: string;
  mode?: string;
  type: string;
  upgradeOf?: string;
}

interface Category {
  label: string;
  description?: string;
  items: readonly Item[];
  completionPercent?: number;
  completionItemsNeeded?: number;
}

interface DataFile {
  categories: readonly Category[];
}

interface Guide {
  slug: string;
  label: string;
  section: string;
  description: string;
  title?: string;
  completionTotal?: number;
  groups: ReadonlyArray<{ label: string; items: readonly Item[] }>;
}

const SITE_URL = `https://th3r3dfox.github.io${BASE_PATH}`;
const MIN_ITEMS = 3;

// Categories that are not a list of things to find in the world.
const EXCLUDED_CATEGORIES = new ReadonlySet<string>(["Materium"]);

// Names that match what players search for better than the internal category names.
const LABEL_OVERRIDES: ReadonlyMap<string, string> = new Map([
  ["Cylinder", "Psalm Cylinders"],
  ["Silk Spools", "Spool Fragments"],
  ["Silkeater", "Silkeaters"],
]);

const MODE_TAGS: ReadonlyMap<string, string> = new Map([
  ["normal", "Not in Steel Soul"],
  ["steel", "Steel Soul only"],
]);

const ROOT_DIR = path.resolve(import.meta.dirname, "..");
const DATA_DIR = path.join(ROOT_DIR, "src", "data");
const DIST_DIR = path.join(ROOT_DIR, "dist");

const ACT_NAMES: ReadonlyMap<number, string> = new Map([
  [1, "Act I"],
  [2, "Act II"],
  [3, "Act III"],
]);

function readData(name: string): DataFile {
  const filePath = path.join(DATA_DIR, `${name}.json`);
  return JSON.parse(fs.readFileSync(filePath, "utf8")) as DataFile;
}

function escapeHTML(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replaceAll("'", "")
    .replaceAll(/[^\da-z]+/g, "-")
    .replaceAll(/^-|-$/g, "");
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

function getSceneAreas(): ReadonlyMap<string, string> {
  const areas = new Map<string, string>();
  for (const category of readData("scenes").categories) {
    for (const item of category.items) {
      if (item.scene !== undefined) {
        areas.set(item.scene, category.label);
      }
    }
  }
  return areas;
}

function singleCategoryGuides(
  fileName: string,
  section: string,
): readonly Guide[] {
  return readData(fileName)
    .categories.filter((category) => !EXCLUDED_CATEGORIES.has(category.label))
    .map((category) => {
      const label = LABEL_OVERRIDES.get(category.label) ?? category.label;
      return {
        slug: slugify(label),
        label,
        section,
        description: category.description ?? "",
        completionTotal: registerCompletion(category),
        groups: [{ label: "", items: category.items }],
      };
    })
    .filter((guide) => countItems(guide) >= MIN_ITEMS);
}

function mergedGuide(
  fileName: string,
  label: string,
  section: string,
  description: string,
): Guide {
  return {
    slug: slugify(label),
    label,
    section,
    description,
    groups: readData(fileName).categories.map((category) => ({
      label: category.label,
      items: category.items,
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
  if (guide.title !== undefined) {
    return guide.title;
  }
  return `All ${countItems(guide)} ${guide.label} in Silksong - Locations and Checklist`;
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
        `<script type="application/ld+json">${JSON.stringify(data).replaceAll("<", String.raw`<`)}</script>`,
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
  const area = item.scene === undefined ? undefined : areas.get(item.scene);
  const group = item.group?.trim() === "" ? undefined : item.group;
  const tags = [
    {
      text: completionTags.get(item),
      className: "tag-gold",
    },
    {
      text: item.act === undefined ? undefined : ACT_NAMES.get(item.act),
      className: "",
    },
    { text: area, className: "" },
    {
      text:
        group === undefined ? undefined : `Only one ${group} can be obtained`,
      className: "",
    },
    {
      text: MODE_TAGS.get(item.mode ?? ""),
      className: "",
    },
    {
      text: item.missable === true ? "Missable" : undefined,
      className: "tag-warn",
    },
  ]
    .filter((tag) => tag.text !== undefined && tag.text !== "")
    .map(
      (tag) =>
        `<span class="tag${tag.className === "" ? "" : ` ${tag.className}`}">${escapeHTML(tag.text ?? "")}</span>`,
    )
    .join("");

  const icon =
    item.icon === undefined
      ? ""
      : `<img src="${BASE_PATH}/assets/${escapeHTML(item.icon)}" width="48" height="48" alt="" loading="lazy" />`;

  const wikiLink =
    item.link === undefined
    || !item.link.startsWith("https://hollowknight.wiki")
      ? ""
      : ` <a class="wiki-link" href="${escapeHTML(item.link)}" rel="noopener">Wiki</a>`;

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
          position: 1,
          name: "Silksong Tracker",
          item: `${SITE_URL}/`,
        },
        {
          "@type": "ListItem",
          position: 2,
          name: "Guides",
          item: `${SITE_URL}/guides/`,
        },
        { "@type": "ListItem", position: 3, name: guide.label, item: url },
      ],
    },
    {
      "@context": "https://schema.org",
      "@type": "ItemList",
      name: `${guide.label} in Hollow Knight: Silksong`,
      numberOfItems: allItems.length,
      itemListElement: allItems.map((item, index) => ({
        "@type": "ListItem",
        position: index + 1,
        name: item.label,
      })),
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
      name: title,
      url,
      isPartOf: {
        "@type": "WebSite",
        name: "Silksong Tracker",
        url: `${SITE_URL}/`,
      },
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
  const today = new Date().toISOString().slice(0, 10);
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
