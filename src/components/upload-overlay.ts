import { lazyHTMLElement } from "../app/elements.ts";
import { initModalClose } from "./modal.ts";

const getUploadOverlay = lazyHTMLElement("upload-overlay");

export function showUploadOverlay(): void {
  getUploadOverlay().classList.remove("hidden");
}

export function hideUploadOverlay(): void {
  getUploadOverlay().classList.add("hidden");
}

export function initUploadOverlay(): void {
  initModalClose(getUploadOverlay(), hideUploadOverlay);
}
