import { createElement, lazyHTMLElement } from "../app/elements.ts";
import { createHeadingId } from "../strings.ts";

// DOM elements are mutable.
// eslint-disable-next-line complete/type-declaration-immutability
interface TocSection {
  readonly heading: HTMLElement;
  /** The text of the heading without its progress, which the ID is created from. */
  readonly label: string;
}

// eslint-disable-next-line complete/type-declaration-immutability
export interface TocGroup extends TocSection {
  readonly sections: readonly TocSection[];
}

// eslint-disable-next-line complete/type-declaration-immutability
interface TocEntry {
  readonly link: HTMLAnchorElement;
  readonly listItem: HTMLLIElement;
  /** The ID of the heading of the group that the entry is in. */
  readonly groupId: string;
}

// eslint-disable-next-line complete/type-declaration-immutability
interface TocGroupEntry {
  readonly listItem: HTMLLIElement;
  /** The ID of the group heading. */
  readonly id: string;
  readonly sublist: HTMLElement;
}

const getTocList = lazyHTMLElement("toc-list");

/** How long the scroll spy waits after a click before following the scroll again. */
const TOC_CLICK_SCROLL_MS = 800;

/** The entry of each group and section heading. */
let tocEntries: ReadonlyMap<HTMLElement, TocEntry> = new Map();
const linkHeadings = new WeakMap<Element, HTMLElement>();
let tocGroups: readonly TocGroupEntry[] = [];

let tocObserver: IntersectionObserver | undefined;
let isScrollingFromTocClick = false;
let tocClickScrollTimeout: ReturnType<typeof setTimeout> | undefined;

/** The header ID of the TOC group whose sections are shown. */
let openTocGroupId: string | undefined;

/** The header ID of the TOC group that the user collapsed by clicking on it while it was open. */
let collapsedTocGroupId: string | undefined;

/** Does nothing if the heading is not in the table of contents. */
export function setTocEntryText(heading: HTMLElement, text: string): void {
  const entry = tocEntries.get(heading);
  if (entry !== undefined) {
    entry.link.textContent = text;
  }
}

/** Does nothing if the heading is not in the table of contents. */
export function setTocEntryHidden(
  heading: HTMLElement,
  isHidden: boolean,
): void {
  tocEntries.get(heading)?.listItem.classList.toggle("hidden", isHidden);
}

/** Builds the table of contents of the Progress tab and highlights the section being read. */
export function buildTOC(groups: readonly TocGroup[]): void {
  const entries = new Map<HTMLElement, TocEntry>();
  const groupEntries: TocGroupEntry[] = [];
  const usedIds = new Set<string>();
  /** `groupId` is the ID of the group heading, which is left out for the group itself. */
  const addEntry = (
    section: TocSection,
    className: string,
    groupId?: string,
  ) => {
    const { heading, label } = section;
    heading.id = createHeadingId(label, usedIds);
    usedIds.add(heading.id);

    const link = createElement("a", "", label);
    link.href = `#${heading.id}`;
    const listItem = createElement("li", className, link);
    entries.set(heading, {
      link,
      listItem,
      groupId: groupId ?? heading.id,
    });
    linkHeadings.set(link, heading);
    return listItem;
  };

  for (const group of groups) {
    const listItem = addEntry(group, "toc-group");
    const groupId = group.heading.id;
    const sublist = createElement(
      "ul",
      "toc-sublist hidden",
      ...group.sections.map((section) =>
        addEntry(section, "toc-item", groupId),
      ),
    );
    listItem.append(sublist);
    groupEntries.push({
      listItem,
      id: groupId,
      sublist,
    });
  }

  getTocList().replaceChildren(...groupEntries.map(({ listItem }) => listItem));
  tocEntries = entries;
  tocGroups = groupEntries;
  openTocGroupId = undefined;

  initScrollSpy();
}

/** Shows the sections of one group and hides the others, or hides them all. */
function openTocGroup(id: string | undefined) {
  openTocGroupId = id;

  // Toggling with an explicit state does not touch the DOM when nothing changes.
  for (const { listItem, id: groupId, sublist } of tocGroups) {
    const isOpen = groupId === id;
    listItem.classList.toggle("open", isOpen);
    sublist.classList.toggle("hidden", !isOpen);
  }
}

/** Highlights the link of a heading and opens its group. */
function highlightTocEntry(heading: HTMLElement) {
  const activeEntry = tocEntries.get(heading);
  if (activeEntry === undefined) {
    return;
  }

  for (const { link } of tocEntries.values()) {
    link.classList.toggle("active", link === activeEntry.link);
  }

  // A collapsed group stays collapsed until the user leaves it.
  if (activeEntry.groupId !== collapsedTocGroupId) {
    collapsedTocGroupId = undefined;
  }
  openTocGroup(
    collapsedTocGroupId === undefined ? activeEntry.groupId : undefined,
  );
}

function initScrollSpy() {
  tocObserver?.disconnect();
  tocObserver = new IntersectionObserver(
    (observerEntries: readonly IntersectionObserverEntry[]) => {
      // A click on a link has already highlighted its section.
      if (isScrollingFromTocClick) {
        return;
      }

      const visible = observerEntries.find((entry) => entry.isIntersecting);
      if (visible?.target instanceof HTMLElement) {
        highlightTocEntry(visible.target);
      }
    },
    {
      rootMargin: "-10% 0px -40% 0px",
      threshold: 0.6,
    },
  );

  for (const heading of tocEntries.keys()) {
    tocObserver.observe(heading);
  }
}

/** Handles the clicks on the links of every table of contents that is built. */
export function initToc(): void {
  getTocList().addEventListener("click", (event) => {
    const link =
      event.target instanceof Element
        ? (event.target.closest("a") ?? undefined)
        : undefined;
    const heading = link === undefined ? undefined : linkHeadings.get(link);
    if (heading === undefined) {
      return;
    }

    event.preventDefault();
    onTocLinkClick(heading);
  });
}

function onTocLinkClick(heading: HTMLElement) {
  if (heading.id === openTocGroupId) {
    collapsedTocGroupId = heading.id;
    openTocGroup(undefined);
    return;
  }

  collapsedTocGroupId = undefined;
  isScrollingFromTocClick = true;
  highlightTocEntry(heading);

  heading.scrollIntoView({ behavior: "instant" });

  clearTimeout(tocClickScrollTimeout);
  tocClickScrollTimeout = setTimeout(() => {
    isScrollingFromTocClick = false;
  }, TOC_CLICK_SCROLL_MS);
}
