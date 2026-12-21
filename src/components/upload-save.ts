import { lazyHTMLElement } from "../app/elements.ts";
import { getDropzone } from "../app/page-elements.ts";
import { showUploadOverlay } from "./upload-overlay.ts";

const getUploadSaveButton = lazyHTMLElement("upload-save");

export function initUploadSave(): void {
  getUploadSaveButton().addEventListener("click", onClick);
}

function onClick() {
  showUploadOverlay();
  getDropzone().focus();
}
