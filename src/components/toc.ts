import { getHTMLElements, tocList } from "../elements.ts";

let tocObserver: IntersectionObserver | undefined;
let isManualScroll = false; // prevent observer interference
let manualScrollTimeout: ReturnType<typeof setTimeout> | undefined;

/**
 * The header ID of the TOC category that the user collapsed by clicking on it while it was open.
 */
let collapsedTocCategoryId: string | undefined;

export function getHeadingText(heading: Element): string {
  const percent = heading.querySelector(".category-percent");
  const text = heading.textContent;
  return (
    percent === null ? text : text.replace(percent.textContent, "")
  ).trim();
}

export function buildDynamicTOC(): void {
  tocList.innerHTML = "";

  const headers = getHTMLElements(
    document,
    "#allprogress-grid h2, #allprogress-grid h3",
  );

  let currentCategory: HTMLLIElement | undefined;
  let currentSubList: HTMLUListElement | undefined;

  // A category can have the same name as its group (e.g. "Bosses"), so IDs are made unique.
  const usedIds = new Set<string>();

  for (const header of headers) {
    const tag = header.tagName.toLowerCase();
    const text = getHeadingText(header);
    if (text === "") {
      continue;
    }

    if (header.id === "") {
      const cleanId = text
        .toLowerCase()
        .replaceAll(/\s+/g, "-")
        .replaceAll(/[^\w-]/g, "");
      const baseId = `section-${cleanId}`;
      let id = baseId;
      for (let i = 2; usedIds.has(id); i++) {
        id = `${baseId}-${i}`;
      }
      header.id = id;
    }
    usedIds.add(header.id);

    if (tag === "h2") {
      const li = document.createElement("li");
      li.className = "toc-category";
      li.dataset["manual"] = "false";

      const a = document.createElement("a");
      a.href = `#${header.id}`;
      a.textContent = text;

      li.append(a);
      currentSubList = document.createElement("ul");
      currentSubList.className = "toc-sublist hidden";
      li.append(currentSubList);
      tocList.append(li);
      currentCategory = li;
    } else if (
      tag === "h3"
      && currentCategory !== undefined
      && currentSubList !== undefined
    ) {
      const subLi = document.createElement("li");
      subLi.className = "toc-item";
      const a = document.createElement("a");
      a.href = `#${header.id}`;
      a.textContent = text;
      subLi.append(a);
      currentSubList.append(subLi);
    }
  }

  if (document.querySelector(".toc-legend")) {
    return;
  }

  // Append legend block at the bottom of the TOC.
  const legendBlock = document.createElement("div");
  legendBlock.className = "toc-legend";
  legendBlock.innerHTML = `
    <div class="legend-title">Legend</div>
    <ul class="legend-list">
      <li><i class="fa-solid fa-arrow-up"></i> Upgrade of another tool</li>
      <li><i class="fa-solid fa-code-branch"></i> Mutually exclusive item</li>
      <li><span class="legend-missable">!</span> Missable item</li>
    </ul>
  `;
  tocList.parentElement?.append(legendBlock);
}

export function initScrollSpy(): void {
  const tocLinks = getHTMLElements(document, ".toc-item a, .toc-category > a");

  // Prevent duplicate observers
  if (tocObserver !== undefined) {
    tocObserver.disconnect();
  }

  // The TOC is rebuilt together with the grid, so these lookups can be done once instead of on
  // every section change.
  const linksByTargetId = new Map<string, Element>();
  for (const link of tocLinks) {
    const href = link.getAttribute("href");
    if (href !== null && href.startsWith("#")) {
      linksByTargetId.set(href.slice(1), link);
    }
  }

  const tocCategories = getHTMLElements(document, ".toc-category").map(
    (category) => ({
      category,
      sublist: category.querySelector(".toc-sublist"),
    }),
  );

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
    for (const link of tocLinks) {
      link.classList.toggle("active", link === match);
    }

    for (const { category, sublist } of tocCategories) {
      const isOpen =
        category === parentCategory && collapsedTocCategoryId === undefined;
      category.classList.toggle("open", isOpen);
      sublist?.classList.toggle("hidden", !isOpen);
    }
  };

  // Create IntersectionObserver for automatic scroll highlighting.
  tocObserver = new IntersectionObserver(
    (entries: readonly IntersectionObserverEntry[]) => {
      if (isManualScroll) {
        return;
      } // Skip updates during manual scroll

      for (const entry of entries) {
        if (entry.isIntersecting) {
          updateTocState(entry.target.id);
          break;
        }
      }
    },
    {
      threshold: 0.6, // At least 60% visible is required
      rootMargin: "-10% 0px -40% 0px", // Delays the change slightly
    },
  );

  const handleTocClick = (event: Event) => {
    event.preventDefault();

    const link = event.currentTarget as HTMLAnchorElement;
    const href = link.getAttribute("href");
    if (href === null || !href.startsWith("#")) {
      return;
    }

    const targetId = href.replace("#", "");

    const category = link.parentElement;
    if (
      category !== null
      && category.classList.contains("toc-category")
      && category.classList.contains("open")
    ) {
      collapsedTocCategoryId = targetId;
      category.classList.remove("open");
      category.querySelector(".toc-sublist")?.classList.add("hidden");
      return;
    }

    collapsedTocCategoryId = undefined;
    const targetElement = document.querySelector<HTMLElement>(`#${targetId}`); // adding # to get by id
    if (!targetElement) {
      return;
    }

    // Prevent observer from overriding click highlight.
    isManualScroll = true;
    updateTocState(targetId);

    targetElement.scrollIntoView({ behavior: "instant" });

    // Reenable observer slightly after scroll completes.
    clearTimeout(manualScrollTimeout);
    manualScrollTimeout = setTimeout(() => {
      isManualScroll = false;
    }, 800); // adjust if your scroll is slower/faster
  };

  // Attach click listeners
  for (const link of tocLinks) {
    link.addEventListener("click", handleTocClick);
  }

  // Observe all headers
  const headers = getHTMLElements(
    document,
    "#allprogress-grid h2, #allprogress-grid h3",
  );
  for (const section of headers) {
    tocObserver.observe(section);
  }
}

function getTocCategoryId(category: Element | null): string | undefined {
  const href = category?.querySelector(":scope > a")?.getAttribute("href");
  return href?.startsWith("#") === true ? href.slice(1) : undefined;
}
