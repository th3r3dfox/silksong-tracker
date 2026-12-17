import { assertArray } from "complete-common";
import {
  formatPercent,
  getCategoryCompletion,
  getItemCompletionPercent,
} from "../completion.ts";
import { getStoredActFilter } from "../components/acts-dropdown.ts";
import {
  isManualMode,
  isManuallyMarked,
  toggleManualItem,
} from "../components/manual-mode.ts";
import { showOnlyMissing } from "../components/show-only-missing.ts";
import { showSpoilers } from "../components/show-spoilers.ts";
import { BASE_PATH } from "../constants.ts";
import bossesJSON from "../data/bosses.json" with { type: "json" };
import completionJSON from "../data/completion.json" with { type: "json" };
import essentialsJSON from "../data/essentials.json" with { type: "json" };
import journalJSON from "../data/journal.json" with { type: "json" };
import mainJSON from "../data/main.json" with { type: "json" };
import miniBossesJSON from "../data/mini-bosses.json" with { type: "json" };
import scenesJSON from "../data/scenes.json" with { type: "json" };
import wishesJSON from "../data/wishes.json" with { type: "json" };

import {
  allProgressGrid,
  getHTMLElement,
  getHTMLElements,
  infoContent,
  infoOverlay,
  tocList,
} from "../elements.ts";
import {
  getSaveData,
  getSaveDataFlags,
  getSaveDataMode,
  getSaveDataValue,
  getSecretAreas,
} from "../save-data.ts";
import type { Category } from "../types/Category.ts";
import type { Item } from "../types/Item.ts";

let tocObserver: IntersectionObserver | undefined;
let isManualScroll = false; // prevent observer interference

/**
 * The header ID of the TOC category that the user collapsed by clicking on it while it was open.
 */
let collapsedTocCategoryId: string | undefined;

/** How far outside the scroll viewport (in px) a block stays rendered. */
const VIRTUALIZE_MARGIN_PX = 1500;

interface VirtualBlock {
  mount: () => void;
  unmount: () => void;
}

let blockObserver: IntersectionObserver | undefined;
const virtualBlocks = new WeakMap<Element, VirtualBlock>();

/** For each manual tracking key, the functions that re-render the sections containing that item. */
const sectionRenderers = new Map<string, Array<() => unknown>>();

/** Matches the `.main-section-block .grid` CSS. */
const GRID_MIN_COLUMN_PX = 140;
const GRID_GAP_PX = 12;

/**
 * Height of one row of cards, including the badge space above and the gap. Refined by measuring a
 * real card.
 */
let rowPitchPx = 200;
let rowPitchCalibrated = false;

interface HeightEstimate {
  subgrid: HTMLElement;
  count: number;
}

/** Unmounted blocks that were never rendered, so their height is still a guess. */
const estimatedBlocks = new Set<HeightEstimate>();

function applyHeightEstimates(blocks: Iterable<HeightEstimate>) {
  const list = [...blocks];

  // Read every width before writing any height to avoid repeated layouts.
  const widths = list.map((block) => block.subgrid.clientWidth);

  for (const [index, block] of list.entries()) {
    const width = widths[index] ?? 0;
    const columns = Math.max(
      1,
      Math.floor((width + GRID_GAP_PX) / (GRID_MIN_COLUMN_PX + GRID_GAP_PX)),
    );
    const rows = Math.ceil(block.count / columns);
    block.subgrid.style.height = `${rows * rowPitchPx}px`;
  }
}

/** Measures a real card once, so the guessed heights of the other blocks get closer. */
function calibrateRowPitch(subgrid: HTMLElement) {
  if (rowPitchCalibrated) {
    return;
  }

  const card = subgrid.firstElementChild;
  if (!(card instanceof HTMLElement)) {
    return;
  }

  const marginTop = Number.parseFloat(getComputedStyle(card).marginTop);
  rowPitchPx = card.offsetHeight + marginTop + GRID_GAP_PX;
  rowPitchCalibrated = true;
  applyHeightEstimates(estimatedBlocks);
}

/**
 * Replaces a block's cards with a fixed-height placeholder so the layout and scroll position stay
 * the same while the DOM stays small.
 *
 * @returns Whether the block was collapsed.
 */
function collapseBlock(section: HTMLElement, subgrid: HTMLElement): boolean {
  const { height } = subgrid.getBoundingClientRect();

  // A hidden tab or section measures 0; keep the cards instead of collapsing to nothing.
  if (height === 0) {
    return false;
  }

  subgrid.style.height = `${height}px`;
  subgrid.innerHTML = "";
  section.dataset["unmounted"] = "";
  return true;
}

/** The completion percentage and tooltip of each item that counts towards completion. */
const completionBadges = new Map<Item, { percent: number; tooltip: string }>();

function getCompletionTooltip(category: Category, percent: number): string {
  const needed = category.completionItemsNeeded;
  return needed === undefined
    ? "Adds to the in-game completion percentage"
    : `Every ${needed} add ${formatPercent(percent * needed)} to the in-game completion percentage`;
}

function getHeadingText(heading: Element): string {
  const percent = heading.querySelector(".category-percent");
  const text = heading.textContent;
  return (
    percent === null ? text : text.replace(percent.textContent, "")
  ).trim();
}

export function updateTabProgress(): void {
  initProgressListeners();
  const spoilerOn = showSpoilers.checked;
  const showMissingOnly = showOnlyMissing.checked;
  allProgressGrid.innerHTML = "";
  sectionRenderers.clear();
  estimatedBlocks.clear();

  blockObserver?.disconnect();
  blockObserver = new IntersectionObserver(
    (entries: readonly IntersectionObserverEntry[]) => {
      for (const entry of entries) {
        const block = virtualBlocks.get(entry.target);
        if (block === undefined) {
          continue;
        }

        if (entry.isIntersecting) {
          block.mount();
        } else {
          block.unmount();
        }
      }
    },
    {
      // The page scrolls inside <main>, not the window, so it must be the root for the margin to
      // extend past the scroll container's clip.
      root: getHTMLElement("main"),
      rootMargin: `${VIRTUALIZE_MARGIN_PX}px 0px`,
    },
  );

  const allCategories: Array<{
    title: string;
    categories: Category[];
  }> = [
    { title: "Main Progress", categories: mainJSON.categories as Category[] },
    {
      title: "Essential Items",
      categories: essentialsJSON.categories as Category[],
    },
    { title: "Bosses", categories: bossesJSON.categories as Category[] },
    {
      title: "Mini-Bosses",
      categories: miniBossesJSON.categories as Category[],
    },
    {
      title: "Completion",
      categories: completionJSON.categories as Category[],
    },
    { title: "Wishes", categories: wishesJSON.categories as Category[] },
    { title: "Journal", categories: journalJSON.categories as Category[] },
    { title: "Rooms", categories: scenesJSON.categories as Category[] },
  ];

  for (const { title, categories } of allCategories) {
    assertArray(
      categories,
      "The contents of one of the JSON files was not an array.",
    );

    const categoryHeader = document.createElement("h2");
    categoryHeader.className = "category-header";
    categoryHeader.textContent = title;
    categoryHeader.style.marginTop = "2rem";
    categoryHeader.style.marginBottom = "1rem";
    allProgressGrid.append(categoryHeader);

    for (const category of categories) {
      const section = document.createElement("div");
      section.className = "main-section-block";

      const heading = document.createElement("h3");
      heading.className = "category-title";
      heading.textContent = category.label;

      const { items } = category;

      const count = document.createElement("span");
      count.className = "category-count";
      heading.append(count);

      for (const item of items) {
        const percent = getItemCompletionPercent(category, item);
        if (percent !== undefined && percent > 0) {
          completionBadges.set(item, {
            percent,
            tooltip: getCompletionTooltip(category, percent),
          });
        }
      }

      let percentSpan: HTMLSpanElement | undefined;
      if (category.completionPercent !== undefined) {
        percentSpan = document.createElement("span");
        percentSpan.className = "category-percent";
        percentSpan.title = "Counts towards the in-game completion percentage";
        heading.append(percentSpan);
      }

      section.append(heading);

      const desc = document.createElement("p");
      desc.className = "category-description";
      desc.textContent = category.description;
      section.append(desc);

      const subgrid = document.createElement("div");
      subgrid.className = "grid";

      // Blocks start unmounted; the observer mounts the ones near the viewport.
      let mounted = false;
      const estimate: HeightEstimate = { subgrid, count: 0 };
      section.dataset["unmounted"] = "";

      // This closure depends on the variables of the current loop iteration.
      const renderSection = () => {
        const filteredItems = getFilteredItems(items, showMissingOnly);
        const { obtained, total } = getCategoryProgress(filteredItems);
        count.textContent = ` ${obtained}/${total}`;

        if (percentSpan !== undefined) {
          const completion = getCategoryCompletion(
            category,
            items.filter(matchMode),
            isItemUnlocked,
          );
          percentSpan.textContent = isTracking()
            ? `${formatPercent(completion.obtained)} / ${formatPercent(completion.total)}`
            : formatPercent(completion.total);
        }

        if (heading.id !== "") {
          const tocLink = tocList.querySelector(`a[href="#${heading.id}"]`);
          if (tocLink !== null) {
            tocLink.textContent = getHeadingText(heading);
          }
        }

        // A manual toggle re-renders every section containing the item, including off-screen ones,
        // which only need their count updated.
        const visible = mounted
          ? renderGenericGrid(subgrid, filteredItems, spoilerOn)
          : countVisibleItems(filteredItems);
        estimate.count = visible;
        section.style.display = showMissingOnly && visible === 0 ? "none" : "";

        return { filteredItems, visible };
      };

      virtualBlocks.set(section, {
        mount: () => {
          if (mounted) {
            return;
          }

          mounted = true;
          estimatedBlocks.delete(estimate);
          subgrid.style.height = "";
          delete section.dataset["unmounted"];
          renderSection();
          calibrateRowPitch(subgrid);
        },
        unmount: () => {
          mounted &&= !collapseBlock(section, subgrid);
        },
      });

      for (const item of items) {
        const renderers = sectionRenderers.get(getManualKey(item)) ?? [];
        renderers.push(renderSection);
        sectionRenderers.set(getManualKey(item), renderers);
      }

      const { filteredItems, visible } = renderSection();

      if (filteredItems.length === 0 || (showMissingOnly && visible === 0)) {
        continue;
      }

      section.append(subgrid);
      allProgressGrid.append(section);
      estimatedBlocks.add(estimate);
      blockObserver.observe(section);
    }
  }

  applyHeightEstimates(estimatedBlocks);

  buildDynamicTOC();
  initScrollSpy();
}

function getFilteredItems(
  items: readonly Item[],
  showMissingOnly: boolean,
): readonly Item[] {
  const tracking = isTracking();

  const obtainedGroups = new Set<string>();
  if (tracking) {
    for (const i of items) {
      if (typeof i.group === "string" && i.group !== "" && isItemUnlocked(i)) {
        obtainedGroups.add(i.group);
      }
    }
  }

  const actFilter = getStoredActFilter();

  const filteredItems = items.filter(
    (item: Item) => actFilter.includes(item.act) && matchMode(item),
  );

  if (!showMissingOnly || !tracking) {
    return filteredItems;
  }

  return filteredItems.filter((item: Item) => {
    if (isItemUnlocked(item)) {
      return false;
    }

    return !(
      item.unobtainable === true
      && typeof item.group === "string"
      && obtainedGroups.has(item.group)
    );
  });
}

function getCategoryProgress(filteredItems: readonly Item[]): {
  obtained: number;
  total: number;
} {
  const tracking = isTracking();

  let obtained = 0;
  let total = 0;

  for (const item of filteredItems) {
    const unlocked = isItemUnlocked(item);

    if (item.type === "tool" && item.upgradeOf !== undefined) {
      continue;
    }

    if (!tracking) {
      total++;
      continue;
    }

    if (
      item.unobtainable === true
      && typeof item.group === "string"
      && item.group.trim() !== ""
      && filteredItems.some((i) => i.group === item.group && isItemUnlocked(i))
      && !unlocked
    ) {
      continue;
    }

    total++;
    if (unlocked) {
      obtained++;
    }
  }

  return { obtained, total };
}

function onManualToggle(item: Item) {
  toggleManualItem(getManualKey(item));

  // Only re-render the sections that contain this item, since rebuilding the whole tab is slow.
  const renderers = sectionRenderers.get(getManualKey(item)) ?? [];
  for (const renderSection of renderers) {
    renderSection();
  }

  renderWorldMapPins();
}

let progressListenerRegistered = false;

const PLACEHOLDER_ICON_PATH = `${BASE_PATH}/assets/icons/placeholder.png`;

function initProgressListeners() {
  if (progressListenerRegistered) {
    return;
  }
  progressListenerRegistered = true;

  globalThis.addEventListener("save-data-changed", () => {
    updateTabProgress();
  });

  // One delegated listener per event type, instead of several per card.
  allProgressGrid.addEventListener("click", handleGridClick);
  allProgressGrid.addEventListener("mouseover", handleGridMouseOver);
  allProgressGrid.addEventListener("mouseout", handleGridMouseOut);

  // The "error" event does not bubble, so it has to be caught in the capture phase.
  document.addEventListener("error", handleIconLoadError, true);
}

function handleIconLoadError(event: Event) {
  const img = event.target;
  if (!(img instanceof HTMLImageElement)) {
    return;
  }

  const isItemIcon =
    img.closest(".boss") !== null
    || img.classList.contains("info-image")
    || img.classList.contains("map-pin");
  if (!isItemIcon || img.getAttribute("src") === PLACEHOLDER_ICON_PATH) {
    return;
  }

  img.src = PLACEHOLDER_ICON_PATH;
}

let mapListenerRegistered = false;

function initWorldMapListeners() {
  if (mapListenerRegistered) {
    return;
  }
  mapListenerRegistered = true;

  globalThis.addEventListener("save-data-changed", () => {
    renderWorldMapPins();
  });
  globalThis.addEventListener("manual-progress-changed", () => {
    renderWorldMapPins();
  });
}

/** Item IDs are not unique across the data files, so the type and label are included. */
function getManualKey(item: Item): string {
  return `${item.type}:${item.id}:${item.label}`;
}

/** Whether there is any progress to show, either from a loaded save or from manual tracking. */
function isTracking(): boolean {
  return isManualMode() || getSaveData() !== undefined;
}

function isItemUnlocked(item: Item): boolean {
  if (isManualMode()) {
    return isManuallyMarked(getManualKey(item));
  }

  const saveData = getSaveData();
  if (saveData === undefined) {
    return false;
  }

  return getUnlocked(
    item,
    getSaveDataValue(saveData, getSaveDataFlags(), item),
  );
}

/** Returns the manual tracking keys of every item unlocked in the currently loaded save. */
export function getUnlockedItemKeysFromSave(): readonly string[] {
  const saveData = getSaveData();
  if (saveData === undefined) {
    return [];
  }

  const saveDataFlags = getSaveDataFlags();
  const itemKeys = collectAllItems()
    .filter((item) =>
      getUnlocked(item, getSaveDataValue(saveData, saveDataFlags, item)),
    )
    .map((item) => getManualKey(item));

  return [...new Set(itemKeys)];
}

function getUnlocked(item: Item, value: unknown): boolean {
  if (item.type === "quest") {
    return value === "completed" || value === true;
  }

  if (item.type === "level") {
    const numberValue = typeof value === "number" ? value : 0;
    return numberValue >= item.required;
  }

  if (item.type === "collectable") {
    const numberValue = typeof value === "number" ? value : 0;
    return numberValue > 0;
  }

  if (item.type === "quill" && typeof value === "number") {
    return item.id === `QuillState_${value}` && [1, 2, 3].includes(value);
  }

  if (item.type === "journal") {
    // Fix: count as complete if numeric progress >= required OR if value is boolean true
    const numberValue = typeof value === "number" ? value : 0;
    const { required } = item;
    return numberValue >= required || value === true;
  }

  if (item.type === "anyOf") {
    const anyOfResults: unknown[] = Array.isArray(value) ? value : [];
    return item.anyOf.some((check, index) => {
      const someValue = anyOfResults[index];

      const evaluateCheck = (): boolean => {
        switch (check.type) {
          case "flag":
          case "sceneBool":
          case "sceneVisited": {
            return someValue === true;
          }

          case "flagInt": {
            return typeof someValue === "number" ? someValue >= 1 : false;
          }

          case "level": {
            const current = typeof someValue === "number" ? someValue : 0;
            return current >= check.required;
          }
        }
      };

      return evaluateCheck();
    });
  }

  if (item.type === "key") {
    return value === true;
  }

  if (item.type === "sceneVisited") {
    const visitedScenes = getSaveData()?.playerData.scenesVisited ?? [];

    return (
      Array.isArray(visitedScenes)
      && visitedScenes.includes(item.scene)
      && getSecretAreas(item).every((secret) => secret.found)
    );
  }

  return value === true || value === "collected" || value === "deposited";
}

function buildDynamicTOC() {
  tocList.innerHTML = "";

  const headers = getHTMLElements(
    document,
    "#allprogress-grid h2, #allprogress-grid h3",
  );

  let currentCategory: HTMLLIElement | undefined;
  let currentSubList: HTMLUListElement | undefined;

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
      header.id = `section-${cleanId}`;
    }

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

function resolveIconSrc(icon: string | undefined): string {
  const clean = (icon ?? "").trim();
  if (clean === "") {
    return "";
  }

  if (clean.startsWith("http") || clean.startsWith("/")) {
    return clean;
  }

  if (clean.startsWith("assets/")) {
    return `${BASE_PATH}/${clean}`;
  }

  return `${BASE_PATH}/assets/${clean}`;
}

function resolveMapImageSrc(src: string): string {
  const clean = src.trim();
  if (clean === "") {
    return "";
  }

  if (clean.startsWith("http") || clean.startsWith("/")) {
    return clean;
  }

  return `${BASE_PATH}/${clean}`;
}

function showGenericModal(item: Item) {
  let mapSrc: string | undefined;
  if (item.map === undefined || item.map === "") {
    mapSrc = undefined;
  } else if (item.map.startsWith("http")) {
    mapSrc = item.map;
  } else {
    mapSrc = `${BASE_PATH}/${item.map}`;
  }

  const pinIconSrc = resolveIconSrc(item.icon);

  infoContent.innerHTML = `
    <button id="modalCloseBtn" class="modal-close">✕</button>
    <img src="${pinIconSrc}" alt="${item.label}" class="info-image">
    <h2 class="info-title">${item.label}</h2>

    <p class="info-description">${item.description}</p>

    ${
      item.type === "journal"
      && typeof item.hornetDescription === "string"
      && item.hornetDescription.trim() !== ""
        ? `
        <img src="${BASE_PATH}/assets/ui/divider_journal.png" alt="divider" class="journal-divider" />
        <p class="hornet-description">${item.hornetDescription}</p>
      `
        : ""
    }

    ${
      item.type === "level" && item.obtain !== undefined
        ? `<p class="info-extra"><strong>Obtained:</strong> ${item.obtain}</p>`
        : ""
    }
    ${
      item.type === "level" && item.cost !== undefined
        ? `<p class="info-extra"><strong>Cost:</strong> ${item.cost}</p>`
        : ""
    }
    ${(() => {
      const secrets = getSecretAreas(item);
      if (secrets.length === 0) {
        return "";
      }
      const found = secrets.filter((secret) => secret.found).length;
      const rows = secrets
        .map(
          (secret, index) =>
            `<li class="${secret.found ? "secret-found" : "secret-missing"}">${secret.found ? "&#10003;" : "&#10007;"} Secret area ${index + 1}</li>`,
        )
        .join("");
      return `<p class="info-extra"><strong>Secret areas:</strong> ${found}/${secrets.length} revealed</p><ul class="secret-list">${rows}</ul>`;
    })()}
    ${
      item.type === "collectable" && item.use !== undefined
        ? `<p class="info-extra"><strong>Use:</strong> ${item.use}</p>`
        : ""
    }

${(() => {
  if (item.mapViewer === undefined && (mapSrc === undefined || mapSrc === "")) {
    return "";
  }

  if (item.mapViewer) {
    const pinHtml =
      item.showOnMap === true
        ? `
        <img
          src="${pinIconSrc}"
  class="custom-map-pin"
          style="left:${item.mapViewer.x * 100}%; top:${item.mapViewer.y * 100}%;"
          alt=""
          draggable="false"
        />
      `
        : "";

    return `
  <div class="info-map-wrapper">
    <div class="custom-map-viewer" id="custom-map-${item.id}">
      <div class="custom-map-inner" id="custom-map-inner-${item.id}">
        <img
          src="${resolveMapImageSrc(item.mapViewer.src)}"
          class="custom-map-image"
          id="custom-map-img-${item.id}"
          draggable="false"
          loading="lazy"
        />
        ${pinHtml}
      </div>
    </div>
  </div>
`;
  }

  return `
    <div class="info-map-wrapper">
      <div class="map-loading-overlay">
        <span class="map-loading-text">Loading map...</span>
      </div>
      <iframe
        src="${mapSrc}"
        class="info-map-embed"
        loading="lazy"
        referrerpolicy="no-referrer-when-downgrade"
        allowfullscreen
        onload="this.previousElementSibling.remove()">
      </iframe>
    </div>
  `;
})()}

    ${
      item.link === ""
        ? ""
        : `
        <div class="info-link-wrapper">
          <a href="${item.link}" target="_blank" class="info-link">More info</a>
        </div>
      `
    }
  `;

  infoOverlay.classList.remove("hidden");

  if (item.mapViewer) {
    const viewer = document.querySelector<HTMLElement>(
      `#custom-map-${item.id}`,
    );
    const inner = document.querySelector<HTMLElement>(
      `#custom-map-inner-${item.id}`,
    );
    const img = document.querySelector<HTMLImageElement>(
      `#custom-map-img-${item.id}`,
    );

    if (viewer && inner && img) {
      const { x, y } = item.mapViewer;
      let scale = item.mapViewer.zoom ?? 1;
      let tx = 0;
      let ty = 0;

      const applyTransform = () => {
        inner.style.transform = `translate(-50%, -50%) translate3d(${tx}px, ${ty}px, 0) scale(${scale})`;
      };

      const centerOnXY = () => {
        if (img.naturalWidth === 0 || viewer.clientWidth === 0) {
          return;
        }

        tx = (img.naturalWidth * scale) / 2 - img.naturalWidth * x * scale;
        ty = (img.naturalHeight * scale) / 2 - img.naturalHeight * y * scale;

        applyTransform();
      };

      viewer.addEventListener(
        "wheel",
        (e) => {
          e.preventDefault();
          const rect = viewer.getBoundingClientRect();

          const mouseX = e.clientX - rect.left - rect.width / 2;
          const mouseY = e.clientY - rect.top - rect.height / 2;

          const prevScale = scale;
          const factor = e.deltaY < 0 ? 1.1 : 1 / 1.1;
          const newScale = Math.min(6, Math.max(0.2, scale * factor));

          if (newScale !== prevScale) {
            const actualFactor = newScale / prevScale;
            tx = mouseX - (mouseX - tx) * actualFactor;
            ty = mouseY - (mouseY - ty) * actualFactor;
            scale = newScale;
          }
          applyTransform();
        },
        { passive: false },
      );

      let dragging = false;
      let lastX = 0;
      let lastY = 0;

      viewer.addEventListener("dragstart", (e) => {
        e.preventDefault();
      });

      viewer.addEventListener("pointerdown", (e) => {
        // Stops the browser from starting a native image drag or text selection.
        e.preventDefault();
        dragging = true;
        lastX = e.clientX;
        lastY = e.clientY;
        viewer.setPointerCapture(e.pointerId);
      });

      viewer.addEventListener("pointermove", (e) => {
        if (!dragging) {
          return;
        }
        tx += e.clientX - lastX;
        ty += e.clientY - lastY;
        lastX = e.clientX;
        lastY = e.clientY;
        applyTransform();
      });

      const stopDrag = (e: PointerEvent) => {
        dragging = false;
        try {
          viewer.releasePointerCapture(e.pointerId);
        } catch {
          /* ignore */
        }
      };
      viewer.addEventListener("pointerup", stopDrag);
      viewer.addEventListener("pointercancel", stopDrag);

      const onReady = () => {
        setTimeout(centerOnXY, 10);
      };

      if (img.complete && img.naturalWidth > 0) {
        onReady();
      } else {
        img.addEventListener("load", onReady, { once: true });
      }
    }
  }

  // Attach listener to the *newly created* close button.
  const modalCloseBtn = document.querySelector("#modalCloseBtn");
  if (modalCloseBtn) {
    modalCloseBtn.addEventListener("click", () => {
      infoOverlay.classList.add("hidden");
    });
  }
}

/** Computes whether an item is done or in progress, from the save data or the manual marks. */
function getItemStatus(
  item: Item,
  saveData: ReturnType<typeof getSaveData>,
  saveDataFlags: ReturnType<typeof getSaveDataFlags>,
  manual: boolean,
) {
  const value = getSaveDataValue(saveData, saveDataFlags, item);

  let isDone: boolean;
  let isAccepted = false;

  switch (item.type) {
    case "level": {
      const current = Number.isFinite(Number(value)) ? Number(value) : 0;
      isDone = current >= item.required;
      break;
    }

    case "collectable": {
      const current = Number.isFinite(Number(value)) ? Number(value) : 0;
      isDone = current > 0;
      break;
    }

    case "quill": {
      isDone =
        typeof value === "number"
        && item.id === `QuillState_${value}`
        && [1, 2, 3].includes(value);
      break;
    }

    case "quest": {
      isDone = value === "completed" || value === true;
      isAccepted = value === "accepted";
      break;
    }

    case "relic":
    case "materium":
    case "device": {
      isDone = value === "deposited";
      isAccepted = value === "collected";
      break;
    }

    case "journal": {
      const current = Number.isFinite(Number(value)) ? Number(value) : 0;
      const { required } = item;
      isDone = current >= required;
      isAccepted = current > 0 && current < required;
      break;
    }

    case "anyOf": {
      const anyOfResults: unknown[] = Array.isArray(value) ? value : [];
      isDone = item.anyOf.some((check, index) => {
        const someValue = anyOfResults[index];

        const evaluateCheck = (): boolean => {
          switch (check.type) {
            case "flag":
            case "sceneBool":
            case "sceneVisited": {
              return someValue === true;
            }

            case "flagInt": {
              return typeof someValue === "number" ? someValue >= 1 : false;
            }

            case "level": {
              const current = Number.isFinite(Number(someValue))
                ? Number(someValue)
                : 0;
              return current >= check.required;
            }
          }
        };

        return evaluateCheck();
      });
      break;
    }

    case "key": {
      isDone = value === true;
      break;
    }

    case "sceneVisited": {
      const visitedScenes = getSaveData()?.playerData.scenesVisited ?? [];
      const visited =
        Array.isArray(visitedScenes) && visitedScenes.includes(item.scene);
      const allSecretsFound = getSecretAreas(item).every(
        (secret) => secret.found,
      );
      isDone = visited && allSecretsFound;
      isAccepted = visited && !allSecretsFound;
      break;
    }

    default: {
      isDone = value === true;
      break;
    }
  }

  if (manual) {
    isDone = isManuallyMarked(getManualKey(item));
    isAccepted = false;
  }

  return { value, isDone, isAccepted };
}

interface CardData {
  item: Item;
  img: HTMLImageElement;
  iconPath: string;
  lockedPath: string;
  /** Whether the real icon is shown while hovering (locked cards only). */
  revealOnHover: boolean;
}

const cardData = new WeakMap<Element, CardData>();

function getCardFromEvent(
  event: Event,
): { card: Element; data: CardData } | undefined {
  if (!(event.target instanceof Element)) {
    return undefined;
  }

  const card = event.target.closest(".boss");
  if (card === null) {
    return undefined;
  }

  const data = cardData.get(card);
  return data === undefined ? undefined : { card, data };
}

function handleGridClick(event: MouseEvent) {
  const found = getCardFromEvent(event);
  if (found === undefined || !(event.target instanceof Element)) {
    return;
  }

  const { card, data } = found;
  if (
    event.target.closest(".manual-info-btn") !== null
    || !card.classList.contains("manual-toggle")
  ) {
    showGenericModal(data.item);
    return;
  }

  onManualToggle(data.item);
}

function handleGridMouseOver(event: MouseEvent) {
  const found = getCardFromEvent(event);
  if (found === undefined) {
    return;
  }

  const { card, data } = found;
  if (data.revealOnHover && card.classList.contains("locked")) {
    data.img.src = data.iconPath;
    card.classList.remove("locked");
  }
}

function handleGridMouseOut(event: MouseEvent) {
  const found = getCardFromEvent(event);
  if (found === undefined) {
    return;
  }

  const { card, data } = found;
  const movedWithinCard =
    event.relatedTarget instanceof Node && card.contains(event.relatedTarget);
  if (
    !data.revealOnHover
    || movedWithinCard
    || card.classList.contains("locked")
  ) {
    return;
  }

  data.img.src = data.lockedPath;

  // eslint-disable-next-line no-void
  void data.img.offsetWidth;

  card.classList.add("locked");
}

/** Counts the cards that `renderGenericGrid` would render, without creating any DOM. */
function countVisibleItems(items: readonly Item[]): number {
  if (!showOnlyMissing.checked) {
    return items.length;
  }

  const saveData = getSaveData();
  const saveDataFlags = getSaveDataFlags();
  const manual = isManualMode();

  let count = 0;
  for (const item of items) {
    if (!getItemStatus(item, saveData, saveDataFlags, manual).isDone) {
      count++;
    }
  }

  return count;
}

/**
 * Renders a grid of items (e.g. bosses, relics, tools, etc.) with their unlock states.
 *
 * @returns The number of items rendered.
 */
function renderGenericGrid(
  containerElement: HTMLElement,
  items: readonly Item[],
  spoilerOn: boolean,
): number {
  containerElement.innerHTML = "";

  const saveData = getSaveData();
  const saveDataFlags = getSaveDataFlags();

  const manual = isManualMode();
  const tracking = isTracking();

  const obtainedGroups = new Set<string>();
  for (const i of items) {
    if (
      typeof i.group === "string"
      && i.group.trim() !== ""
      && isItemUnlocked(i)
    ) {
      obtainedGroups.add(i.group);
    }
  }

  let renderedCount = 0;

  for (const item of items) {
    let flag: string | undefined;
    if (item.type === "sceneVisited" || item.type === "anyOf") {
      flag = undefined;
    } else if (item.type === "key" && "flags" in item && item.flags) {
      flag = item.flags.join("|");
    } else {
      const { flag: itemFlag } = item;
      flag = itemFlag;
    }

    const div = document.createElement("div");
    div.className = "boss";

    // Upgrade marker (only for tools that are upgrades of other ones).
    if (item.type === "tool" && item.upgradeOf !== undefined) {
      const upgradeIcon = document.createElement("span");
      upgradeIcon.className = "upgrade-icon";
      upgradeIcon.title = "Upgrade of another tool";
      upgradeIcon.innerHTML = '<i class="fa-solid fa-arrow-up"></i>';
      div.append(upgradeIcon);
    }

    // Act label (ACT I / II / III).
    const romanActs = { 1: "I", 2: "II", 3: "III" };
    const actLabel = document.createElement("span");
    actLabel.className = `act-label act-${item.act}`;
    actLabel.textContent = `ACT ${romanActs[item.act]}`;
    div.append(actLabel);

    div.id = `${containerElement.id}-${item.id}`;
    div.dataset["flag"] = flag;
    if (typeof item.group === "string" && item.group.trim() !== "") {
      div.dataset["group"] = item.group;
    }

    const img = document.createElement("img");
    img.alt = item.label;
    img.loading = "lazy";
    img.decoding = "async";

    const { value, isDone, isAccepted } = getItemStatus(
      item,
      saveData,
      saveDataFlags,
      manual,
    );

    // Unobtainable icon
    if (item.unobtainable === true) {
      const unob = document.createElement("span");
      unob.className = "missable-icon unobtainable-icon";
      unob.title = "Mutually exclusive item  only one of these can be obtained";
      unob.innerHTML = '<i class="fa-solid fa-code-branch"></i>';
      div.append(unob);
    }

    if (
      tracking
      && item.unobtainable === true
      && typeof item.group === "string"
      && obtainedGroups.has(item.group)
      && !isDone
    ) {
      div.classList.add("unobtainable", "done");
    }

    // Hide done items if "Only Missing" is checked.
    if (showOnlyMissing.checked && isDone) {
      continue;
    }

    // Missable icon
    if (item.missable === true) {
      const warn = document.createElement("span");
      warn.className = "missable-icon";
      warn.title = "Missable item - can be permanently lost";
      warn.textContent = "!";
      div.append(warn);
    }

    // Icon handling
    const iconPath = resolveIconSrc(item.icon);
    const lockedPath = `${BASE_PATH}/assets/icons/locked.png`;
    let revealOnHover = false;

    if (isDone) {
      img.src = iconPath;
      div.classList.add("done");
    } else if (isAccepted) {
      img.src = iconPath;
      div.classList.add("accepted");
    } else if (item.unobtainable === true && tracking) {
      img.src = iconPath;
      div.classList.add("unobtainable");
    } else if (spoilerOn) {
      img.src = iconPath;
      div.classList.add("unlocked");
    } else {
      img.src = lockedPath;
      div.classList.add("locked");
      revealOnHover = true;
    }

    // Title
    const title = document.createElement("div");
    title.className = "title";
    title.textContent = item.label;
    div.append(img, title);

    const completionBadge = completionBadges.get(item);
    if (completionBadge !== undefined) {
      const percentBadge = document.createElement("span");
      percentBadge.className = "completion-percent";
      percentBadge.title = completionBadge.tooltip;
      percentBadge.textContent = `+${formatPercent(completionBadge.percent)}`;
      div.append(percentBadge);
    }

    // Journal counter
    if (item.type === "journal" && !manual) {
      const current = Number.isFinite(Number(value)) ? Number(value) : 0;
      const counter = document.createElement("span");
      counter.className = "journal-counter";
      counter.textContent =
        current >= item.required ? `${current}` : `${current}/${item.required}`;
      div.append(counter);
    }

    if (manual) {
      div.classList.add("manual-toggle");
      div.title = isDone ? "Click to unmark" : "Click to mark as collected";

      const infoButton = document.createElement("button");
      infoButton.type = "button";
      infoButton.className = "manual-info-btn";
      infoButton.title = "Show details";
      infoButton.setAttribute("aria-label", `Show details for ${item.label}`);
      infoButton.innerHTML = '<i class="fa-solid fa-circle-info"></i>';
      div.append(infoButton);
    }

    cardData.set(div, { item, img, iconPath, lockedPath, revealOnHover });
    containerElement.append(div);
    renderedCount++;
  }

  return renderedCount;
}

function initScrollSpy() {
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
    setTimeout(() => {
      isManualScroll = false;
    }, 800); // adjust if your scroll is slower/faster
  };

  // Attach click listeners
  for (const link of tocLinks) {
    link.removeEventListener("click", handleTocClick); // Prevent duplicate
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

function matchMode(item: Item) {
  const { mode } = item;

  // No mode -> always visible.
  if (mode === undefined) {
    return true;
  }

  // BEFORE loading a save > show all.
  const saveData = getSaveData();
  if (saveData === undefined) {
    return true;
  }

  // AFTER loading > match mode.
  const saveDataMode = getSaveDataMode();
  return mode === saveDataMode;
}

function collectAllItems(): readonly Item[] {
  const categories = [
    ...(mainJSON.categories as Category[]),
    ...(essentialsJSON.categories as Category[]),
    ...(bossesJSON.categories as Category[]),
    ...(miniBossesJSON.categories as Category[]),
    ...(completionJSON.categories as Category[]),
    ...(wishesJSON.categories as Category[]),
    ...(journalJSON.categories as Category[]),
    ...(scenesJSON.categories as Category[]),
  ];

  return categories.flatMap((c) => c.items);
}

function renderWorldMapPins() {
  const img = document.querySelector<HTMLImageElement>("#worldMap");
  const overlay = document.querySelector<HTMLDivElement>("#mapPinsOverlay");
  const searchInput = document.querySelector<HTMLInputElement>("#map-search");
  const searchCount = document.querySelector<HTMLElement>("#map-search-count");

  if (searchInput) {
    searchInput.addEventListener("input", renderWorldMapPins);
  }
  if (!img || !overlay) {
    return;
  }

  overlay.innerHTML = "";

  const currentSrc = img.getAttribute("src") ?? "";
  const currentResolved = resolveMapImageSrc(currentSrc);
  const searchTerm = searchInput ? searchInput.value.trim().toLowerCase() : "";

  const items = collectAllItems();
  const activeFilters = new Set<string>();

  // eslint-disable-next-line unicorn/prefer-spread
  const nodes = Array.from(
    document.querySelectorAll<HTMLInputElement>("#map-filters input:checked"),
  );

  for (const el of nodes) {
    const val = el.dataset["category"];
    if (typeof val === "string") {
      activeFilters.add(val);
    }
  }

  let matchCount = 0;

  for (const item of items) {
    if (
      item.showOnMap !== true
      || typeof item.mapCategory !== "string"
      || !activeFilters.has(item.mapCategory)
    ) {
      continue;
    }

    if (searchTerm !== "" && !fuzzyMatch(item.label, searchTerm)) {
      continue;
    }

    if (!item.mapViewer) {
      continue;
    }

    const itemMapResolved = resolveMapImageSrc(item.mapViewer.src);
    if (itemMapResolved !== currentResolved) {
      continue;
    }

    const pinSrc = resolveIconSrc(item.icon);
    if (pinSrc === "") {
      continue;
    }

    matchCount++;

    const pin = document.createElement("img");
    pin.className = "map-pin";
    pin.src = pinSrc;
    pin.alt = "";
    pin.draggable = false;
    pin.style.left = `${item.mapViewer.x * 100}%`;
    pin.style.top = `${item.mapViewer.y * 100}%`;

    if (isItemUnlocked(item)) {
      pin.classList.add("obtained");
    }

    pin.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      showGenericModal(item);
    });

    overlay.append(pin);
  }

  if (searchCount) {
    searchCount.textContent =
      searchTerm === ""
        ? ""
        : `${matchCount} result${matchCount === 1 ? "" : "s"}`;
  }
}

function formatLabel(slug: string): string {
  return slug
    .split("-")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

function fuzzyMatch(text: string, pattern: string): boolean {
  if (pattern === "") {
    return true;
  }
  const t = text.toLowerCase();
  const p = pattern.toLowerCase();

  // Always prefer substring match first.
  if (t.includes(p)) {
    return true;
  }

  // Only allow fuzzy for patterns of 3+ chars to avoid noise.
  if (p.length < 3) {
    return false;
  }

  let pi = 0;
  let firstMatch = -1;
  let lastMatch = -1;
  for (let ti = 0; ti < t.length && pi < p.length; ti++) {
    if (t[ti] === p[pi]) {
      if (firstMatch === -1) {
        firstMatch = ti;
      }
      lastMatch = ti;
      pi++;
    }
  }
  if (pi < p.length) {
    return false;
  }

  const spanRatio = (lastMatch - firstMatch + 1) / t.length;
  return spanRatio < 0.5;
}

function generateFilterCheckboxes() {
  const container = document.querySelector<HTMLElement>("#map-filters");
  if (!container) {
    return;
  }

  container.innerHTML = "";

  const allItems = collectAllItems();
  const uniqueCategories = new Set<string>();

  for (const item of allItems) {
    if (
      typeof item.mapCategory === "string"
      && item.mapCategory.trim() !== ""
    ) {
      uniqueCategories.add(item.mapCategory);
    }
  }

  const categoriesList = [...uniqueCategories];

  for (const category of categoriesList) {
    const label = document.createElement("label");
    label.className = "filter-item";

    const input = document.createElement("input");
    input.type = "checkbox";
    input.dataset["category"] = category;
    input.checked = true;

    const span = document.createElement("span");
    span.textContent = formatLabel(category);

    label.append(input, span);
    container.append(label);
  }
}
export function initWorldMapPins(): void {
  initWorldMapListeners();

  const select = document.querySelector<HTMLSelectElement>("#map-act-select");
  const img = document.querySelector<HTMLImageElement>("#worldMap");
  const overlay = document.querySelector<HTMLDivElement>("#mapPinsOverlay");
  const pinsToggle = document.querySelector<HTMLInputElement>("#show-map-pins");

  if (!select || !img || !overlay) {
    return;
  }

  generateFilterCheckboxes();

  if (pinsToggle) {
    const applyPinsVisibility = () => {
      overlay.classList.toggle("hidden", !pinsToggle.checked);
    };
    pinsToggle.addEventListener("change", applyPinsVisibility);
    applyPinsVisibility();
  }

  // eslint-disable-next-line unicorn/prefer-spread
  const categoryFilters = Array.from(
    document.querySelectorAll<HTMLInputElement>("#map-filters input"),
  );

  for (const input of categoryFilters) {
    input.addEventListener("change", () => {
      renderWorldMapPins();
    });
  }

  document.querySelector("#hide-all-filters")?.addEventListener("click", () => {
    for (const categoryFilter of categoryFilters) {
      categoryFilter.checked = false;
    }
    renderWorldMapPins();
  });

  document.querySelector("#show-all-filters")?.addEventListener("click", () => {
    for (const categoryFilter of categoryFilters) {
      categoryFilter.checked = true;
    }
    renderWorldMapPins();
  });

  const setMapFromSelect = () => {
    const v = select.value.trim();
    img.src =
      v.startsWith("http") || v.startsWith("/") ? v : resolveMapImageSrc(v);
  };

  select.addEventListener("change", () => {
    setMapFromSelect();
    img.addEventListener(
      "load",
      () => {
        renderWorldMapPins();
      },
      { once: true },
    );
  });

  img.addEventListener("load", () => {
    renderWorldMapPins();
  });

  if (img.complete) {
    renderWorldMapPins();
  } else {
    setMapFromSelect();
  }
}
