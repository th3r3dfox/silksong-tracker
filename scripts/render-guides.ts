// The HTML of the guide pages, and the sitemap.

import { getItemArea } from "../src/analysis/areas.ts";
import { COMPLETION_PERCENTS } from "../src/analysis/completion.ts";
import { getAssetSrc } from "../src/asset-paths.ts";
import { BASE_PATH, SITE_URL } from "../src/constants.ts";
import { escapeHTML, formatPercent } from "../src/strings.ts";
import { ACT_ROMAN_NUMERALS } from "../src/types/Act.ts";
import type { Item } from "../src/types/Item.ts";
import type { Mode } from "../src/types/Mode.ts";
import type { Guide } from "./guides.ts";
import { countItems } from "./guides.ts";

const SITE_NAME = "Silksong Tracker";

/** The path of the tracker itself. */
const HOME_PATH = `${BASE_PATH}/`;

const MODE_TAGS = {
  normal: "Not in Steel Soul",
  steel: "Steel Soul only",
} as const satisfies Record<Mode, string>;

export interface RenderOptions {
  /** Added to the URL of the stylesheet, so that browsers do not use an old copy. */
  readonly cssVersion: string;
}

/** Returns the path of a guide page, or of the index of the guides if no slug is given. */
function guidePath(slug?: string): string {
  return slug === undefined ? "/guides/" : `/guides/${slug}/`;
}

function guideURL(slug?: string): string {
  return `${SITE_URL}${guidePath(slug)}`;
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

interface PageInfo {
  readonly title: string;
  readonly description: string;
  readonly url: string;
  /** The structured data of the page, for search engines. */
  readonly jsonLD: readonly unknown[];
  /** The HTML of the main element. */
  readonly main: string;
}

function renderHead(
  { title, description, url, jsonLD }: PageInfo,
  options: RenderOptions,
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
    <link rel="icon" type="image/png" href="${getAssetSrc("misc/favicon.png")}" />
    <meta property="og:site_name" content="${SITE_NAME}" />
    <meta property="og:title" content="${escapeHTML(title)}" />
    <meta property="og:description" content="${escapeHTML(description)}" />
    <meta property="og:image" content="${SITE_URL}/assets/misc/preview.png" />
    <meta property="og:type" content="article" />
    <meta property="og:url" content="${url}" />
    <meta name="twitter:card" content="summary_large_image" />
    <link rel="stylesheet" href="${getAssetSrc("css/guide.css")}?v=${options.cssVersion}" />
    ${scripts}
  </head>`;
}

function renderHeader(): string {
  return `<header class="guide-header">
      <a class="guide-logo" href="${HOME_PATH}">
        <img src="${getAssetSrc("misc/favicon.png")}" width="40" height="40" alt="" />
        <span>${SITE_NAME}</span>
      </a>
      <nav class="guide-nav">
        <a class="guide-nav-link" href="${BASE_PATH}${guidePath()}">All guides</a>
        <a class="guide-btn" href="${HOME_PATH}">Open the tracker</a>
      </nav>
    </header>`;
}

function renderFooter(): string {
  return `<footer class="guide-footer">
      <p>
        Item descriptions are based on the
        <a href="https://hollowknight.wiki" rel="noopener">Hollow Knight Wiki</a>
        and on testing by the ${SITE_NAME} community.
      </p>
      <p>
        ${SITE_NAME} is a free, non-commercial fan project and is not affiliated with Team Cherry.
      </p>
    </footer>`;
}

/** Renders a whole page. `main` is the HTML inside of the main element. */
function renderPage(page: PageInfo, options: RenderOptions): string {
  return `${renderHead(page, options)}
  <body>
    ${renderHeader()}
    <main class="guide-main">
      ${page.main}
    </main>
    ${renderFooter()}
  </body>
</html>
`;
}

/** Renders a heading with links to guides below it. */
function renderGuideLinks(
  heading: string,
  guides: readonly Guide[],
  showCounts: boolean,
): string {
  const links = guides
    .map((guide) => {
      const count = showCounts
        ? ` <span class="count">${countItems(guide)}</span>`
        : "";
      return `<li><a href="${BASE_PATH}${guidePath(guide.slug)}">${escapeHTML(guide.label)}</a>${count}</li>`;
    })
    .join("\n          ");

  return `<section class="guide-related">
        <h2>${escapeHTML(heading)}</h2>
        <ul>
          ${links}
        </ul>
      </section>`;
}

function renderTag(text: string, className = "tag"): string {
  return `<span class="${className}">${escapeHTML(text)}</span>`;
}

function renderTags(item: Item): string {
  const tags: string[] = [];

  const completion = COMPLETION_PERCENTS.get(item);
  if (completion !== undefined) {
    tags.push(
      renderTag(
        `+${formatPercent(completion.percent)} completion`,
        "tag tag-gold",
      ),
    );
  }

  tags.push(renderTag(`Act ${ACT_ROMAN_NUMERALS[item.act]}`));

  const area = getItemArea(item);
  if (area !== undefined) {
    tags.push(renderTag(area));
  }

  if (item.group !== undefined) {
    tags.push(renderTag(`Only one ${item.group} can be obtained`));
  }

  if (item.mode !== undefined) {
    tags.push(renderTag(MODE_TAGS[item.mode]));
  }

  if (item.missable === true) {
    tags.push(renderTag("Missable", "tag tag-warn"));
  }

  return tags.join("");
}

function renderItem(item: Item): string {
  const icon = `<img src="${escapeHTML(getAssetSrc(item.icon))}" width="48" height="48" alt="" loading="lazy" />`;

  const wikiLink = item.link.startsWith("https://hollowknight.wiki")
    ? ` <a class="wiki-link" href="${escapeHTML(item.link)}" rel="noopener">Wiki</a>`
    : "";

  return `<li class="guide-item">
            ${icon}
            <div>
              <h3>${escapeHTML(item.label)}</h3>
              <div class="tags">${renderTags(item)}</div>
              <p>${escapeHTML(item.description)}${wikiLink}</p>
            </div>
          </li>`;
}

/** Returns the schema.org data of a guide page, for search engines. */
export function getGuideStructuredData(guide: Guide): readonly unknown[] {
  const allItems = guide.groups.flatMap((group) => group.items);

  return [
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        {
          "@type": "ListItem",
          item: `${SITE_URL}/`,
          name: SITE_NAME,
          position: 1,
        },
        {
          "@type": "ListItem",
          item: guideURL(),
          name: "Guides",
          position: 2,
        },
        {
          "@type": "ListItem",
          item: guideURL(guide.slug),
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
}

/** Renders the list of items of each group, with a heading if there is more than one group. */
function renderGroups(guide: Guide): string {
  return guide.groups
    .filter((group) => group.items.length > 0)
    .map((group) => {
      const heading =
        group.label === "" || guide.groups.length === 1
          ? ""
          : `<h2>${escapeHTML(group.label)} <span class="count">${group.items.length}</span></h2>\n        `;
      const items = group.items
        .map((item) => renderItem(item))
        .join("\n          ");
      return `${heading}<ol class="guide-list">
          ${items}
        </ol>`;
    })
    .join("\n        ");
}

export function renderGuide(
  guide: Guide,
  allGuides: readonly Guide[],
  options: RenderOptions,
): string {
  const itemCount = countItems(guide);
  const completionSentence =
    guide.completionTotal === undefined || guide.completionTotal === 0
      ? ""
      : ` Together they are worth ${formatPercent(guide.completionTotal)} of the in-game completion.`;

  const related = allGuides.filter(
    (other) => other.section === guide.section && other.slug !== guide.slug,
  );
  const relatedBlock =
    related.length === 0
      ? ""
      : renderGuideLinks(`More ${guide.section} guides`, related, false);

  return renderPage(
    {
      title: pageTitle(guide),
      description: metaDescription(guide),
      url: guideURL(guide.slug),
      jsonLD: getGuideStructuredData(guide),
      main: `<nav class="breadcrumb" aria-label="Breadcrumb">
        <a href="${HOME_PATH}">${SITE_NAME}</a> /
        <a href="${BASE_PATH}${guidePath()}">Guides</a> /
        <span>${escapeHTML(guide.label)}</span>
      </nav>
      <h1>All ${escapeHTML(guide.label)} in Hollow Knight: Silksong</h1>
      <p class="guide-intro">
        ${escapeHTML(guide.description)} The list below has ${itemCount} entries, in the same order the tracker uses.${completionSentence}
      </p>
      <div class="guide-cta">
        <p>
          Not sure which ones you already have? Upload your save file to the tracker, or tick
          them off by hand, and it will show only the ones you are missing.
        </p>
        <a class="guide-btn" href="${HOME_PATH}">Check my save</a>
      </div>
      <p class="spoiler-note">This page contains spoilers for item names and locations.</p>
      <section>
        ${renderGroups(guide)}
      </section>
      ${relatedBlock}`,
    },
    options,
  );
}

export function renderIndex(
  guides: readonly Guide[],
  options: RenderOptions,
): string {
  const url = guideURL();
  const title = "Silksong Guides - Every Collectible, Boss and Upgrade";
  const description =
    "Checklists for every collectible in Hollow Knight: Silksong: mask shards, spool fragments, fleas, memory lockets, tools, crests, bosses, wishes and more, with locations.";

  const sections = [...new Set(guides.map((guide) => guide.section))]
    .map((section) =>
      renderGuideLinks(
        section,
        guides.filter((guide) => guide.section === section),
        true,
      ),
    )
    .join("\n      ");

  const jsonLD = [
    {
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      isPartOf: {
        "@type": "WebSite",
        name: SITE_NAME,
        url: `${SITE_URL}/`,
      },
      name: title,
      url,
    },
  ];

  return renderPage(
    {
      title,
      description,
      url,
      jsonLD,
      main: `<h1>Hollow Knight: Silksong guides</h1>
      <p class="guide-intro">
        Full lists of everything you can collect, beat or unlock in Silksong, with where to find
        it and what you need to reach it. Each list comes from the same data the tracker uses to
        read your save.
      </p>
      <div class="guide-cta">
        <p>Want to know what is left in your own game? Upload your save and see it at a glance.</p>
        <a class="guide-btn" href="${HOME_PATH}">Open the tracker</a>
      </div>
      ${sections}`,
    },
    options,
  );
}

export function renderSitemap(guides: readonly Guide[]): string {
  const urls = [
    `${SITE_URL}/`,
    guideURL(),
    ...guides.map((guide) => guideURL(guide.slug)),
  ];
  const entries = urls
    .map((url) => `  <url>\n    <loc>${url}</loc>\n  </url>`)
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries}
</urlset>
`;
}
