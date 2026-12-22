import { getItemResultIn } from "../analysis/analyze-save.ts";
import { isExcludedByGroup } from "../analysis/category.ts";
import { ALL_ITEMS, getItemKey } from "../analysis/items.ts";
import { getActiveAnalysis } from "../app/active-analysis.ts";
import {
  createElement,
  createExternalLink,
  createImage,
  lazyHTMLElement,
  whenImageLoaded,
} from "../app/elements.ts";
import { getActiveOutOfReachKeys } from "../app/out-of-reach.ts";
import { getAssetSrc, getPositionMap, getWorldMapSrc } from "../asset-paths.ts";
import type {
  ImageArea,
  Item,
  MapPosition,
  SecretArea,
} from "../types/Item.ts";
import { markAsItemIcon } from "./icon-fallback.ts";
import { getItemStatuses } from "./item-statuses.ts";
import { createMapPin } from "./map-pin.ts";
import { initModal, showModal } from "./modal.ts";
import { attachPanZoom } from "./pan-zoom.ts";

const getInfoContent = lazyHTMLElement("info-content");
const getInfoOverlay = lazyHTMLElement("info-overlay");
const getCloseInfoModalButton = lazyHTMLElement("close-info-modal");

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

function createItemImage(src: string, label: string) {
  const img = createImage(src, "info-image", label);
  markAsItemIcon(img);
  return img;
}

type RoomPosition = SecretArea["positions"][number];

const PLACE_LIST_FORMAT = new Intl.ListFormat("en-GB", { type: "conjunction" });

/** Describes a position in a room in words, such as "top left" or "centre". */
function describeRoomPosition({ x, y }: RoomPosition): string {
  const words: string[] = [];
  if (y < 1 / 3) {
    words.push("top");
  } else if (y > 2 / 3) {
    words.push("bottom");
  }
  if (x < 1 / 3) {
    words.push("left");
  } else if (x > 2 / 3) {
    words.push("right");
  }

  return words.length === 0 ? "centre" : words.join(" ");
}

function describeSecretArea(secret: SecretArea): string {
  const places = new Set(secret.positions.map(describeRoomPosition));
  return `${PLACE_LIST_FORMAT.format(places)} of the room`;
}

function getSecretAreas(
  item: Item,
): ReadonlyArray<{ readonly found: boolean; readonly secret: SecretArea }> {
  if (item.type !== "sceneVisited" || item.secrets === undefined) {
    return [];
  }

  const { secrets } = getItemResultIn(getActiveAnalysis(), item);
  const foundById = new Map(secrets.map(({ id, found }) => [id, found]));
  return item.secrets
    .filter((secret) => foundById.has(secret.id))
    .map((secret) => ({
      found: foundById.get(secret.id) === true,
      secret,
    }));
}

function createSecretAreas(item: Item): readonly HTMLElement[] {
  const secrets = getSecretAreas(item);
  if (secrets.length === 0) {
    return [];
  }

  const found = secrets.filter((secret) => secret.found).length;
  const rows = secrets.map(({ found: isFound, secret }, index) =>
    createElement(
      "li",
      isFound ? "secret-found" : "secret-missing",
      `${isFound ? "\u{2713}" : "\u{2717}"} Secret area ${index + 1}: ${describeSecretArea(secret)}`,
    ),
  );

  return [
    createExtra("Secret areas", `${found}/${secrets.length} revealed`),
    createElement(
      "p",
      "secret-hint",
      "A secret area is a part of the room hidden behind a wall that looks solid. Walk into it to reveal it.",
    ),
    createElement("ul", "secret-list", ...rows),
  ];
}

/** The room image with a numbered marker on each secret area. */
function createRoomImage(
  item: Item,
  src: string,
  area: ImageArea,
): HTMLElement {
  const img = createImage(src, "info-room-image", item.label);
  markAsItemIcon(img);

  const markers = getSecretAreas(item).flatMap(({ found, secret }, index) =>
    secret.positions.map((position) => {
      const marker = createElement(
        "span",
        found ? "secret-marker secret-found" : "secret-marker secret-missing",
        String(index + 1),
      );
      marker.style.left = `${(area.x + position.x * area.width) * 100}%`;
      marker.style.top = `${(area.y + position.y * area.height) * 100}%`;
      return marker;
    }),
  );

  return createElement("div", "info-room-image-wrapper", img, ...markers);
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
    view.x = img.naturalWidth * view.scale * (0.5 - mapViewer.x);
    view.y = img.naturalHeight * view.scale * (0.5 - mapViewer.y);
    view.apply();
  };

  whenImageLoaded(img, centerOnPin);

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

function isOutOfReach(item: Item): boolean {
  return (
    getActiveOutOfReachKeys()?.has(getItemKey(item)) === true
    && !isExcludedByGroup(getActiveAnalysis(), item, ALL_ITEMS)
  );
}

export function showItemModal(item: Item): void {
  const pinIconSrc = getAssetSrc(item.icon);
  const children: Array<Node | string> = [
    item.type === "sceneVisited"
    && item.iconRoomArea !== undefined
    && item.secrets !== undefined
      ? createRoomImage(item, pinIconSrc, item.iconRoomArea)
      : createItemImage(pinIconSrc, item.label),
    createElement("h2", "info-title", item.label),
    createElement("p", "info-description", item.description),
  ];

  if (item.type === "journal" && item.hornetDescription !== undefined) {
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

  children.push(
    ...getItemStatuses(item, isOutOfReach(item)).map(({ label, description }) =>
      createExtra(label, description),
    ),
    ...createSecretAreas(item),
  );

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

  children.push(
    createElement(
      "div",
      "info-link-wrapper",
      createExternalLink(item.link, "info-link", "More info"),
    ),
  );

  getInfoContent().replaceChildren(getCloseInfoModalButton(), ...children);
  showModal(getInfoOverlay());
}

export function initItemModal(): void {
  initModal(getInfoOverlay(), getCloseInfoModalButton());
}
