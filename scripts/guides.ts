// Decides which guide pages exist, and which items each one lists.

import { assertDefined, ReadonlySet } from "complete-common";
import { getCategoryCompletion } from "../src/analysis/completion.ts";
import { CATEGORY_GROUPS, DATA_FILES } from "../src/analysis/items.ts";
import { slugify } from "../src/strings.ts";
import type { Category } from "../src/types/Category.ts";
import type { Item } from "../src/types/Item.ts";

type DataFileName = keyof typeof DATA_FILES;

export interface Guide {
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

/** The fewest items that a guide of a single category can have. */
export const MIN_ITEMS = 3;

// Categories that are not a list of things to find in the world.
const EXCLUDED_CATEGORIES = new ReadonlySet<string>(["Materium"]);

// Names that match what players search for better than the internal category names.
const LABEL_OVERRIDES: ReadonlyMap<string, string> = new Map([
  ["Cylinder", "Psalm Cylinders"],
  ["Silkeater", "Silkeaters"],
  ["Silk Spools", "Spool Fragments"],
]);

/** Returns the completion total of a category, if it counts at all. */
function getCompletionTotal(category: Category): number | undefined {
  return category.completionPercent === undefined
    ? undefined
    : getCategoryCompletion(category, category.items, () => false).total;
}

/** Returns the title of a data file in the Progress tab. */
function getGroupTitle(fileName: DataFileName): string {
  const group = CATEGORY_GROUPS.find(({ name }) => name === fileName);
  assertDefined(group, `The data file is not in a category group: ${fileName}`);
  return group.title;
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
        completionTotal: getCompletionTotal(category),
        description: category.description ?? "",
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

/** The texts of a guide that merges every category of a data file. */
interface MergedGuideInfo {
  readonly label: string;
  readonly section: string;
  readonly description: string;
  readonly title?: string;
}

function mergedGuide(fileName: DataFileName, info: MergedGuideInfo): Guide {
  return {
    ...info,
    slug: slugify(info.label),
    groups: DATA_FILES[fileName].map((category) => ({
      items: category.items,
      label: category.label,
    })),
  };
}

export function countItems(guide: Guide): number {
  return guide.groups.reduce((sum, group) => sum + group.items.length, 0);
}

export function getGuides(): readonly Guide[] {
  const guides = [
    ...singleCategoryGuides("main", getGroupTitle("main")),
    ...singleCategoryGuides("essentials", getGroupTitle("essentials")),
    mergedGuide("bosses", {
      label: "Bosses",
      section: "Bosses and Enemies",
      description:
        "Every boss in Hollow Knight: Silksong, including the stronger variants you can fight later on.",
    }),
    mergedGuide("mini-bosses", {
      label: "Mini-Bosses",
      section: "Bosses and Enemies",
      description:
        "Every Void Mass and every rare tough enemy you need to hunt down in Hollow Knight: Silksong.",
      title: "Silksong Void Masses and Mini-Bosses - All Locations",
    }),
    mergedGuide("wishes", {
      label: "Wishes",
      section: "Wishes",
      description:
        "Every wish (quest) in Hollow Knight: Silksong, from the main story wishes to the ones posted on the Wishwalls.",
    }),
    mergedGuide("journal", {
      label: "Hunter's Journal Entries",
      section: "Hunter's Journal",
      description:
        "Every creature you can record in the Hunter's Journal, in the order they appear in the game.",
    }),
    mergedGuide("reelbugs", {
      label: "Reelbugs",
      section: "Reelbugs",
      description:
        "Every reelbug you can catch with the Linecaster in Hollow Knight: Silksong, and where to find it.",
    }),
    ...singleCategoryGuides("completion", "Collectibles and World"),
  ];

  const slugs = new Set<string>();
  for (const { slug } of guides) {
    if (slugs.has(slug)) {
      throw new Error(`More than one guide has the slug: ${slug}`);
    }
    slugs.add(slug);
  }

  return guides;
}
