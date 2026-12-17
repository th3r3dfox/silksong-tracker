import { getItemResultIn } from "../analysis/category.ts";
import { resolveIconSrc, resolveMapImageSrc } from "../asset-paths.ts";
import { BASE_PATH } from "../constants.ts";
import { infoContent, infoOverlay } from "../elements.ts";
import type { Item } from "../types/Item.ts";
import { getActiveAnalysis } from "./manual-mode.ts";
import { attachPanZoom } from "./pan-zoom.ts";

export function showItemModal(item: Item): void {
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
      const { secrets } = getItemResultIn(getActiveAnalysis(), item);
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
      const view = attachPanZoom(viewer, inner, {
        maxScale: 6,
        getMinScale: () => 0.2,
      });
      view.scale = item.mapViewer.zoom ?? 1;
      view.apply();

      const centerOnXY = () => {
        if (img.naturalWidth === 0 || viewer.clientWidth === 0) {
          return;
        }

        view.x =
          (img.naturalWidth * view.scale) / 2
          - img.naturalWidth * x * view.scale;
        view.y =
          (img.naturalHeight * view.scale) / 2
          - img.naturalHeight * y * view.scale;
        view.apply();
      };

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
