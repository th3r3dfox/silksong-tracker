import { getHTMLElement } from "../elements.ts";
import { dropzone } from "../page-elements.ts";
import { showUploadOverlay } from "./upload-overlay.ts";

const uploadSave = getHTMLElement("upload-save");

export function initUploadSave(): void {
  uploadSave.addEventListener("click", onClick);
}

function onClick() {
  showUploadOverlay();
  dropzone.focus();
}
