import { readSaveFile, showSave } from "../app/save-data.ts";
import { showToast } from "../app/toast.ts";
import { hideUploadOverlay, showUploadOverlay } from "./upload-overlay.ts";

/**
 * Loads a file that the user chose, and closes the upload window if it is a valid save.
 *
 * @returns Whether the save was loaded.
 */
export async function uploadSaveFile(file: File | undefined): Promise<boolean> {
  const { save, error } =
    file === undefined
      ? { error: "No file selected." }
      : await readSaveFile(file);

  if (save === undefined) {
    showToast(error);
    showUploadOverlay();
    return false;
  }

  showSave(save, "Save file loaded successfully!");
  hideUploadOverlay();
  return true;
}
