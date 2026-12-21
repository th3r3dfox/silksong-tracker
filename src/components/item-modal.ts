import { getItemResultIn } from "../analysis/analyze-save.ts";
import { getActiveAnalysis } from "../app/active-analysis.ts";
import {
  createElement,
  createImage,
  lazyHTMLElement,
} from "../app/elements.ts";
import { getAssetSrc, getPositionMap, getWorldMapSrc } from "../asset-paths.ts";
import type { Item, MapPosition } from "../types/Item.ts";
import { createMapPin } from "./map-pin.ts";
import { initModalClose } from "./modal.ts";
import { attachPanZoom } from "./pan-zoom.ts";

const getInfoContent = lazyHTMLElement("info-content");
const getInfoOverlay = lazyHTMLElement("info-overlay");

const MAP_VIEWER_ZOOM = 2;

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
  mapViewer: MapPosition,
  pinIconSrc: string,
  showPin: boolean,
): HTMLElement {
  const img = createImage(
    getWorldMapSrc(getPositionMap(mapViewer)),
    "pan-zoom-image",
  );
  img.loading = "lazy";

  const inner = createElement("div", "pan-zoom-stage", img);
  if (showPin) {
    inner.append(createMapPin(mapViewer, pinIconSrc, "custom-map-pin"));
  }

  const viewer = createElement(
    "div",
    "custom-map-viewer pan-zoom-viewport",
    inner,
  );

  const view = attachPanZoom(viewer, inner, {
    getMinScale: () => 0.2,
  });
  view.scale = MAP_VIEWER_ZOOM;
  view.apply();

  const centerOnPin = () => {
    view.x =
      (img.naturalWidth * view.scale) / 2
      - img.naturalWidth * mapViewer.x * view.scale;
    view.y =
      (img.naturalHeight * view.scale) / 2
      - img.naturalHeight * mapViewer.y * view.scale;
    view.apply();
  };

  if (img.complete && img.naturalWidth > 0) {
    centerOnPin();
  } else {
    img.addEventListener("load", centerOnPin, { once: true });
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
  const pinIconSrc = getAssetSrc(item.icon);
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
        getAssetSrc("ui/divider_journal.png"),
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

  if (item.mapViewer !== undefined) {
    children.push(
      createMapViewer(
        item.mapViewer,
        pinIconSrc,
        item.mapCategory !== undefined,
      ),
    );
  } else if (item.type === "journal" && item.map !== undefined) {
    children.push(createMapEmbed(item.map));
  }

  const link = createElement("a", "info-link", "More info");
  link.href = item.link;
  link.target = "_blank";
  link.rel = "noopener";
  children.push(createElement("div", "info-link-wrapper", link));

  getInfoContent().replaceChildren(...children);
  getInfoOverlay().classList.remove("hidden");
}

export function initItemModal(): void {
  initModalClose(getInfoOverlay(), closeItemModal);
}

function closeItemModal() {
  getInfoOverlay().classList.add("hidden");
}
