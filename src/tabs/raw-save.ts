import loader from "@monaco-editor/loader";
import type * as monaco from "monaco-editor";
import { createElement, getHTMLElement } from "../app/elements.ts";
import type { LoadedSave } from "../app/save-store.ts";
import { getLoadedSave } from "../app/save-store.ts";
import { copyToClipboard, runInBackground, showToast } from "../app/utils.ts";

const rawSaveDataCopy = getHTMLElement("raw-save-data-copy");
const rawSaveJsonDataDownload = getHTMLElement("raw-save-json-data-download");
const rawSaveDataOutput = getHTMLElement("raw-save-data-output");

/** Created on first use, and shared so that renders started while Monaco loads reuse it. */
let editorPromise: Promise<monaco.editor.IStandaloneCodeEditor> | undefined;

/**
 * The save that the editor shows, so that rendering the same save again keeps the scroll position,
 * folds and selection.
 */
let shownSaveData: LoadedSave["rawSave"] | undefined;
let isSaveDataShown = false;

function formatSaveData(saveData: unknown): string {
  return JSON.stringify(saveData, undefined, 2);
}

/** Returns the formatted save, or shows a message and returns undefined if no save is loaded. */
function getFormattedSaveOrWarn(): string | undefined {
  const saveData = getLoadedSave()?.rawSave;
  if (saveData === undefined) {
    showToast("No save loaded yet.");
    return undefined;
  }

  return formatSaveData(saveData);
}

export function initRawSaveData(): void {
  rawSaveDataCopy.addEventListener("click", () => {
    const json = getFormattedSaveOrWarn();
    if (json === undefined) {
      return;
    }

    runInBackground(
      copyToClipboard(json, "JSON copied to clipboard."),
      "Failed to copy to the clipboard",
    );
  });

  rawSaveJsonDataDownload.addEventListener("click", () => {
    const json = getFormattedSaveOrWarn();
    if (json === undefined) {
      return;
    }

    const blob = new Blob([json], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = createElement("a", "");
    a.href = url;
    a.download = "silksong-save.json";
    a.click();

    // Revoking the URL in the same task can cancel the download in some browsers.
    setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 0);
  });
}

async function createEditor(): Promise<monaco.editor.IStandaloneCodeEditor> {
  const monacoInstance = await loader.init();
  return monacoInstance.editor.create(rawSaveDataOutput, {
    bracketPairColorization: {
      enabled: true,
    },
    contextmenu: true,
    find: {
      seedSearchStringFromSelection: "always",
      autoFindInSelection: "never",
      addExtraSpaceOnTop: false,
    },
    folding: true,
    foldingHighlight: true,
    fontSize: 14,
    formatOnPaste: true,
    formatOnType: false,
    // We use JavaScript for JSON syntax highlighting, since folding does not work with JSON.
    language: "javascript",
    lineNumbers: "on",
    matchBrackets: "always",
    minimap: {
      enabled: false,
    },
    readOnly: true,
    renderWhitespace: "selection",
    showFoldingControls: "always",
    theme: "vs-dark",
    value: "",
    wordWrap: "on",
  });
}

/** The error is logged by the caller of the render, so it is not logged here. */
async function createEditorOrAllowRetry(): Promise<monaco.editor.IStandaloneCodeEditor> {
  try {
    return await createEditor();
  } catch (error) {
    // Allow the next render to try again.
    editorPromise = undefined;
    showToast("Failed to initialize the code editor.");
    throw error;
  }
}

export async function updateTabRawSaveData(): Promise<void> {
  editorPromise ??= createEditorOrAllowRetry();
  const editor = await editorPromise;

  const saveData = getLoadedSave()?.rawSave;
  if (isSaveDataShown && saveData === shownSaveData) {
    return;
  }
  shownSaveData = saveData;
  isSaveDataShown = true;

  editor.setValue(
    saveData === undefined ? "No save file loaded." : formatSaveData(saveData),
  );
}
