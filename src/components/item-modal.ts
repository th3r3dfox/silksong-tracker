import { getItemResultIn } from "../analysis/category.ts";
import { resolveIconSrc, resolveMapImageSrc } from "../asset-paths.ts";
import { BASE_PATH } from "../constants.ts";
import { infoContent, infoOverlay } from "../elements.ts";
import type { Item } from "../types/Item.ts";
import { getActiveAnalysis } from "./manual-mode.ts";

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
