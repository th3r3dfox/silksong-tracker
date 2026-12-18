import { tocList } from "../elements.ts";
import { createHeadingId } from "../strings.ts";

// DOM elements are mutable.
// eslint-disable-next-line complete/type-declaration-immutability
interface TocSection {
  readonly heading: HTMLElement;
  /** The text of the heading without its progress, which the ID is created from. */
  readonly label: string;

  /** The text of the link, when it is not the label. */
  readonly text?: string;
}

// eslint-disable-next-line complete/type-declaration-immutability
export interface TocGroup extends TocSection {
  readonly sections: readonly TocSection[];
}

/** How long the scroll spy waits after a click before following the scroll again. */
const MANUAL_SCROLL_MS = 800;

let tocObserver: IntersectionObserver | undefined;
let isManualScroll = false;
let manualScrollTimeout: ReturnType<typeof setTimeout> | undefined;

/**
 * The header ID of the TOC category that the user collapsed by clicking on it while it was open.
 */
let collapsedTocCategoryId: string | undefined;

function createTocLink(section: TocSection) {
  const link = document.createElement("a");
  link.href = `#${section.heading.id}`;
  link.textContent = section.text ?? section.label;
  return link;
}

/**
 * Builds the table of contents of the Progress tab and highlights the section being read.
 *
 * @returns The link of each heading, so that its text can be updated with the progress.
 */
export function buildTOC(
  groups: readonly TocGroup[],
): ReadonlyMap<HTMLElement, HTMLAnchorElement> {
  const links = new Map<HTMLElement, HTMLAnchorElement>();
  const categories: Array<{ category: HTMLLIElement; sublist: HTMLElement }> =
    [];
  const usedIds = new Set<string>();
  const addLink = (section: TocSection) => {
    section.heading.id = createHeadingId(section.label, usedIds);
    usedIds.add(section.heading.id);

    const link = createTocLink(section);
    links.set(section.heading, link);
    return link;
  };

  tocList.replaceChildren();

  for (const group of groups) {
    const groupLink = addLink(group);

    const sublist = document.createElement("ul");
    sublist.className = "toc-sublist hidden";

    for (const section of group.sections) {
      const link = addLink(section);

      const item = document.createElement("li");
      item.className = "toc-item";
      item.append(link);
      sublist.append(item);
    }

    const category = document.createElement("li");
    category.className = "toc-category";
    category.append(groupLink, sublist);
    tocList.append(category);
    categories.push({
      category,
      sublist,
    });
  }

  initScrollSpy(links, categories);

  return links;
}

function initScrollSpy(
  links: ReadonlyMap<HTMLElement, HTMLAnchorElement>,
  categories: ReadonlyArray<{
    readonly category: HTMLLIElement;
    readonly sublist: HTMLElement;
  }>,
) {
  tocObserver?.disconnect();

  const linksByTargetId = new Map<string, HTMLAnchorElement>();
  for (const [heading, link] of links) {
    linksByTargetId.set(heading.id, link);
  }

  const updateTocState = (targetId: string) => {
    const match = linksByTargetId.get(targetId);
    if (match === undefined) {
      return;
    }

    const parentCategory = match.closest(".toc-category");

    // A collapsed category stays collapsed until the user leaves it.
    if (getTocCategoryId(parentCategory) !== collapsedTocCategoryId) {
      collapsedTocCategoryId = undefined;
    }

    // Toggling with an explicit state does not touch the DOM when nothing changes.
    for (const link of links.values()) {
      link.classList.toggle("active", link === match);
    }

    for (const { category, sublist } of categories) {
      const isOpen =
        category === parentCategory && collapsedTocCategoryId === undefined;
      category.classList.toggle("open", isOpen);
      sublist.classList.toggle("hidden", !isOpen);
    }
  };

  tocObserver = new IntersectionObserver(
    (entries: readonly IntersectionObserverEntry[]) => {
      // A click on a link has already highlighted its section.
      if (isManualScroll) {
        return;
      }

      for (const entry of entries) {
        if (entry.isIntersecting) {
          updateTocState(entry.target.id);
          break;
        }
      }
    },
    {
      rootMargin: "-10% 0px -40% 0px",
      threshold: 0.6,
    },
  );

  for (const [heading, link] of links) {
    link.addEventListener("click", (event) => {
      event.preventDefault();
      onTocLinkClick(link, heading, updateTocState);
    });

    tocObserver.observe(heading);
  }
}

function onTocLinkClick(
  link: HTMLAnchorElement,
  heading: HTMLElement,
  updateTocState: (targetId: string) => void,
) {
  const category = link.parentElement;
  if (
    category !== null
    && category.classList.contains("toc-category")
    && category.classList.contains("open")
  ) {
    collapsedTocCategoryId = heading.id;
    category.classList.remove("open");
    category.querySelector(".toc-sublist")?.classList.add("hidden");
    return;
  }

  collapsedTocCategoryId = undefined;
  isManualScroll = true;
  updateTocState(heading.id);

  heading.scrollIntoView({ behavior: "instant" });

  clearTimeout(manualScrollTimeout);
  manualScrollTimeout = setTimeout(() => {
    isManualScroll = false;
  }, MANUAL_SCROLL_MS);
}

function getTocCategoryId(category: Element | null): string | undefined {
  const href = category?.querySelector(":scope > a")?.getAttribute("href");
  return href?.startsWith("#") === true ? href.slice(1) : undefined;
}
