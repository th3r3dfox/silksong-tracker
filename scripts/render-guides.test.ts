import { describe, expect, test } from "vitest";
import { SITE_URL } from "../src/constants.ts";
import type { Item } from "../src/types/Item.ts";
import type { Guide } from "./guides.ts";
import type { RenderOptions } from "./render-guides.ts";
import { renderGuide, renderIndex, renderSitemap } from "./render-guides.ts";

const ITEM = {
  act: 2,
  description: "Sold by a merchant.",
  flag: "hasRelic",
  icon: "icons/relic.png",
  id: "relic",
  label: "Relic",
  link: "https://hollowknight.wiki/w/Relic",
  type: "flag",
} as const satisfies Item;

const GUIDE = {
  slug: "relics",
  label: "Relics",
  section: "Essential Items",
  description: "Every relic.",
  groups: [
    {
      label: "",
      items: [ITEM],
    },
  ],
} as const satisfies Guide;

const RELATED_GUIDE = {
  ...GUIDE,
  slug: "keys",
  label: "Keys",
} as const satisfies Guide;

const OTHER_GUIDE = {
  ...GUIDE,
  slug: "bosses",
  label: "Bosses",
  section: "Bosses and Enemies",
} as const satisfies Guide;

const GUIDES = [GUIDE, RELATED_GUIDE, OTHER_GUIDE] as const;

const OPTIONS = { cssVersion: "test" } as const satisfies RenderOptions;

/** Renders a guide that only has one item. */
function renderWithItem(item: Item): string {
  return renderGuide(
    {
      ...GUIDE,
      groups: [
        {
          label: "",
          items: [item],
        },
      ],
    },
    GUIDES,
    OPTIONS,
  );
}

function getStructuredData(html: string): readonly unknown[] {
  return html
    .matchAll(/<script type="application\/ld\+json">(?<json>.*?)<\/script>/gv)
    .map((match): unknown => JSON.parse(match.groups?.["json"] ?? ""))
    .toArray();
}

describe("renderGuide", () => {
  test("shows the details of an item", () => {
    const html = renderWithItem({
      ...ITEM,
      area: "Greymoor",
      group: "Curse",
      missable: true,
      mode: "steel",
    });
    expect(html).toContain("<h3>Relic</h3>");
    expect(html).toContain("Sold by a merchant.");
    expect(html).toContain('<span class="tag">Act II</span>');
    expect(html).toContain('<span class="tag">Greymoor</span>');
    expect(html).toContain(
      '<span class="tag">Only one Curse can be obtained</span>',
    );
    expect(html).toContain('<span class="tag">Steel Soul only</span>');
    expect(html).toContain('<span class="tag tag-warn">Missable</span>');
  });

  test("leaves out the tags that do not apply", () => {
    const html = renderWithItem(ITEM);
    expect(html.match(/class="tag[ "]/gv)).toHaveLength(1);
  });

  test("only links to the wiki", () => {
    expect(renderWithItem(ITEM)).toContain(`href="${ITEM.link}"`);
    expect(
      renderWithItem({
        ...ITEM,
        link: "https://example.com",
      }),
    ).not.toContain("https://example.com");
  });

  test("escapes the text of an item", () => {
    const label = '</script><b>"Salt" & Ash</b>';
    const html = renderWithItem({
      ...ITEM,
      label,
    });
    expect(html).not.toContain("<b>");
    expect(html).toContain("&lt;b&gt;&quot;Salt&quot; &amp; Ash&lt;/b&gt;");
    expect(getStructuredData(html)).toContainEqual(
      expect.objectContaining({
        "@type": "ItemList",
        itemListElement: [
          {
            "@type": "ListItem",
            name: label,
            position: 1,
          },
        ],
      }),
    );
  });

  test("shows the heading of each group when there is more than one", () => {
    const items = [ITEM];
    const html = renderGuide(
      {
        ...GUIDE,
        groups: [
          {
            label: "Small",
            items,
          },
          {
            label: "Large",
            items,
          },
          {
            label: "Empty",
            items: [],
          },
        ],
      },
      GUIDES,
      OPTIONS,
    );
    expect(html).toContain('<h2>Small <span class="count">1</span></h2>');
    expect(html).toContain('<h2>Large <span class="count">1</span></h2>');
    expect(html).not.toContain("Empty");
  });

  test("only mentions the completion when the guide counts towards it", () => {
    const sentence = "of the in-game completion.";
    expect(renderGuide(GUIDE, GUIDES, OPTIONS)).not.toContain(sentence);
    expect(
      renderGuide(
        {
          ...GUIDE,
          completionTotal: 5,
        },
        GUIDES,
        OPTIONS,
      ),
    ).toContain(`Together they are worth 5% ${sentence}`);
  });

  test("adds the version of the stylesheet to its URL", () => {
    expect(renderGuide(GUIDE, GUIDES, OPTIONS)).toContain(
      `guide.css?v=${OPTIONS.cssVersion}"`,
    );
  });

  test("links to the other guides of its section", () => {
    const html = renderGuide(GUIDE, GUIDES, OPTIONS);
    expect(html).toContain("/guides/keys/");
    expect(html).not.toContain("/guides/bosses/");
    expect(renderGuide(OTHER_GUIDE, GUIDES, OPTIONS)).not.toContain(
      "More Bosses and Enemies guides",
    );
  });
});

test("the index links to every guide under its section", () => {
  const html = renderIndex(GUIDES, OPTIONS);
  for (const { slug } of GUIDES) {
    expect(html).toContain(`/guides/${slug}/`);
  }
  expect(html.match(/<h2>Essential Items<\/h2>/gv)).toHaveLength(1);
  expect(html).toContain("<h2>Bosses and Enemies</h2>");
});

test("the sitemap has the app, the index and every guide", () => {
  const urls = renderSitemap(GUIDES)
    .matchAll(/<loc>(?<url>.*?)<\/loc>/gv)
    .map((match) => match.groups?.["url"])
    .toArray();
  expect(urls).toStrictEqual([
    `${SITE_URL}/`,
    `${SITE_URL}/guides/`,
    `${SITE_URL}/guides/relics/`,
    `${SITE_URL}/guides/keys/`,
    `${SITE_URL}/guides/bosses/`,
  ]);
});
