import { lazyHTMLElement } from "../app/elements.ts";
import { getDropzone } from "../app/page-elements.ts";
import { hideModal, initModal, showModal } from "./modal.ts";

const getUploadOverlay = lazyHTMLElement("upload-overlay");
const getUploadSaveButton = lazyHTMLElement("upload-save");
const getCloseUploadModalButton = lazyHTMLElement("close-upload-modal");

export function showUploadOverlay(): void {
  showModal(getUploadOverlay());
}

export function hideUploadOverlay(): void {
  hideModal(getUploadOverlay());
}

/** Opens the upload window with the "Upload save" button, and closes it like other modals. */
export function initUploadOverlay(): void {
  initModal(getUploadOverlay(), getCloseUploadModalButton());
  getUploadSaveButton().addEventListener("click", () => {
    showUploadOverlay();
    getDropzone().focus();
  });
}
