import { getHTMLElement } from "../app/elements.ts";
import { initModalClose } from "./modal.ts";

const uploadOverlay = getHTMLElement("upload-overlay");

export function showUploadOverlay(): void {
  uploadOverlay.classList.remove("hidden");
}

export function hideUploadOverlay(): void {
  uploadOverlay.classList.add("hidden");
}

export function initUploadOverlay(): void {
  initModalClose(uploadOverlay, hideUploadOverlay);
}
