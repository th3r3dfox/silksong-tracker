import { getItemResultIn } from "../analysis/category.ts";
import {
  getItemMapSrc,
  resolveIconSrc,
  resolveMapImageSrc,
} from "../asset-paths.ts";
import { BASE_PATH } from "../constants.ts";
import { closeInfoModal, infoContent, infoOverlay } from "../elements.ts";
import type { Item } from "../types/Item.ts";
import { getActiveAnalysis } from "./manual-mode.ts";
import { attachPanZoom } from "./pan-zoom.ts";

const MAP_VIEWER_ZOOM = 2;

function createElement<K extends keyof HTMLElementTagNameMap>(
  tagName: K,
  className: string,
  ...children: ReadonlyArray<Node | string>
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tagName);
  element.className = className;
  element.append(...children);
  return element;
}

function createImage(src: string, className: string, alt = "") {
  const img = createElement("img", className);
  img.src = src;
  img.alt = alt;
  img.draggable = false;
  return img;
}

/** A paragraph such as "<strong>Cost:</strong> 100 rosaries". */
function createExtra(label: string, text: string) {
  return createElement(
    "p",
    "info-extra",
    createElement("strong", "", `${label}:`),
    ` ${text}`,
  );
}

function createCloseButton() {
  const button = createElement("button", "modal-close", "\u{2715}");
  button.type = "button";
  button.addEventListener("click", closeItemModal);
  return button;
}

function createSecretAreas(item: Item): readonly HTMLElement[] {
  const { secrets } = getItemResultIn(getActiveAnalysis(), item);
  if (secrets.length === 0) {
    return [];
  }

  const found = secrets.filter((secret) => secret.found).length;
  const rows = secrets.map((secret, index) =>
    createElement(
      "li",
      secret.found ? "secret-found" : "secret-missing",
      `${secret.found ? "\u{2713}" : "\u{2717}"} Secret area ${index + 1}`,
    ),
  );

  return [
    createExtra("Secret areas", `${found}/${secrets.length} revealed`),
    createElement("ul", "secret-list", ...rows),
  ];
}

function createMapViewer(
  mapViewer: NonNullable<Item["mapViewer"]>,
  pinIconSrc: string,
  showPin: boolean,
): HTMLElement {
  const img = createImage(getItemMapSrc(mapViewer), "custom-map-image");
  img.loading = "lazy";

  const inner = createElement("div", "custom-map-inner", img);
  if (showPin) {
    const pin = createImage(pinIconSrc, "custom-map-pin");
    pin.style.left = `${mapViewer.x * 100}%`;
    pin.style.top = `${mapViewer.y * 100}%`;
    inner.append(pin);
  }

  const viewer = createElement("div", "custom-map-viewer", inner);

  const view = attachPanZoom(viewer, inner, {
    maxScale: 6,
    getMinScale: () => 0.2,
  });
  view.scale = MAP_VIEWER_ZOOM;
  view.apply();

  const centerOnXY = () => {
    if (img.naturalWidth === 0 || viewer.clientWidth === 0) {
      return;
    }

    view.x =
      (img.naturalWidth * view.scale) / 2
      - img.naturalWidth * mapViewer.x * view.scale;
    view.y =
      (img.naturalHeight * view.scale) / 2
      - img.naturalHeight * mapViewer.y * view.scale;
    view.apply();
  };

  // The viewer is only measurable once it is in the document.
  const onReady = () => {
    setTimeout(centerOnXY, 10);
  };
  if (img.complete && img.naturalWidth > 0) {
    onReady();
  } else {
    img.addEventListener("load", onReady, { once: true });
  }

  return createElement("div", "info-map-wrapper", viewer);
}

function createMapEmbed(mapSrc: string): HTMLElement {
  const loadingOverlay = createElement(
    "div",
    "map-loading-overlay",
    createElement("span", "map-loading-text", "Loading map..."),
  );

  const iframe = createElement("iframe", "info-map-embed");
  iframe.src = mapSrc;
  iframe.loading = "lazy";
  iframe.referrerPolicy = "no-referrer-when-downgrade";
  iframe.allowFullscreen = true;
  iframe.addEventListener(
    "load",
    () => {
      loadingOverlay.remove();
    },
    { once: true },
  );

  return createElement("div", "info-map-wrapper", loadingOverlay, iframe);
}

export function showItemModal(item: Item): void {
  const pinIconSrc = resolveIconSrc(item.icon);
  const children: Array<Node | string> = [
    createCloseButton(),
    createImage(pinIconSrc, "info-image", item.label),
    createElement("h2", "info-title", item.label),
    createElement("p", "info-description", item.description),
  ];

  if (
    item.type === "journal"
    && item.hornetDescription !== undefined
    && item.hornetDescription.trim() !== ""
  ) {
    children.push(
      createImage(
        `${BASE_PATH}/assets/ui/divider_journal.png`,
        "journal-divider",
        "divider",
      ),
      createElement("p", "hornet-description", item.hornetDescription),
    );
  }

  if (item.type === "level" || item.type === "quill") {
    if (item.obtain !== undefined) {
      children.push(createExtra("Obtained", item.obtain));
    }
    if (item.cost !== undefined) {
      children.push(createExtra("Cost", item.cost));
    }
  }

  children.push(...createSecretAreas(item));

  if (item.type === "collectable" && item.use !== undefined) {
    children.push(createExtra("Use", item.use));
  }

  const mapSrc = resolveMapImageSrc(
    item.type === "journal" ? (item.map ?? "") : "",
  );
  if (item.mapViewer !== undefined) {
    children.push(
      createMapViewer(
        item.mapViewer,
        pinIconSrc,
        item.mapCategory !== undefined,
      ),
    );
  } else if (mapSrc !== "") {
    children.push(createMapEmbed(mapSrc));
  }

  if (item.link !== "") {
    const link = createElement("a", "info-link", "More info");
    link.href = item.link;
    link.target = "_blank";
    link.rel = "noopener";
    children.push(createElement("div", "info-link-wrapper", link));
  }

  infoContent.replaceChildren(...children);
  infoOverlay.classList.remove("hidden");
}

export function initItemModal(): void {
  closeInfoModal.addEventListener("click", closeItemModal);
  infoOverlay.addEventListener("click", (e) => {
    if (e.target === infoOverlay) {
      closeItemModal();
    }
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      closeItemModal();
    }
  });
}

function closeItemModal() {
  infoOverlay.classList.add("hidden");
}
