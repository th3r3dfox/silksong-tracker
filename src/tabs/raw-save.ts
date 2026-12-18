import loader from "@monaco-editor/loader";
import type * as monaco from "monaco-editor";
import { getHTMLElement } from "../elements.ts";
import { getSaveData } from "../save-store.ts";
import {
  copyToClipboard,
  createElement,
  runInBackground,
  showToast,
} from "../utils.ts";

const rawSaveDataCopy = getHTMLElement("raw-save-data-copy");
const rawSaveJsonDataDownload = getHTMLElement("raw-save-json-data-download");
const rawSaveDataOutput = getHTMLElement("raw-save-data-output");

/** Created on first use, and shared so that renders started while Monaco loads reuse it. */
let editorPromise: Promise<monaco.editor.IStandaloneCodeEditor> | undefined;

function formatSaveData(saveData: unknown): string {
  return JSON.stringify(saveData, undefined, 2);
}

export function initRawSaveData(): void {
  // Copy JSON to clipboard.
  rawSaveDataCopy.addEventListener("click", () => {
    const saveData = getSaveData();
    if (saveData === undefined) {
      showToast("No save loaded yet.");
      return;
    }

    runInBackground(
      copyToClipboard(formatSaveData(saveData), "JSON copied to clipboard."),
      "Failed to copy to the clipboard",
    );
  });

  // Download JSON file
  rawSaveJsonDataDownload.addEventListener("click", () => {
    const saveData = getSaveData();
    if (saveData === undefined) {
      showToast("No save loaded yet.");
      return;
    }
    const blob = new Blob([formatSaveData(saveData)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = createElement("a", "");
    a.href = url;
    a.download = "silksong-save.json";
    a.click();
    URL.revokeObjectURL(url);
  });
}

async function createEditor(): Promise<monaco.editor.IStandaloneCodeEditor> {
  try {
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
  } catch (error) {
    // Allow the next render to try again.
    editorPromise = undefined;
    console.error("Failed to initialize Monaco editor:", error);
    showToast("Failed to initialize the code editor.");
    throw error;
  }
}

export async function updateTabRawSaveData(): Promise<void> {
  editorPromise ??= createEditor();
  const editor = await editorPromise;

  const saveData = getSaveData();
  editor.setValue(
    saveData === undefined ? "No save file loaded." : formatSaveData(saveData),
  );
}
