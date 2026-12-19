import { getHTMLElement } from "../elements.ts";
import { dropzone, uploadOverlay } from "../page-elements.ts";

const uploadSave = getHTMLElement("upload-save");

export function initUploadSave(): void {
  uploadSave.addEventListener("click", onClick);
}

function onClick() {
  uploadOverlay.classList.remove("hidden");
  dropzone.focus();
}
