import { getHTMLElement } from "../app/elements.ts";
import { dropzone } from "../app/page-elements.ts";
import { showUploadOverlay } from "./upload-overlay.ts";

const uploadSave = getHTMLElement("upload-save");

export function initUploadSave(): void {
  uploadSave.addEventListener("click", onClick);
}

function onClick() {
  showUploadOverlay();
  dropzone.focus();
}
