import loader from "@monaco-editor/loader";
import type * as monaco from "monaco-editor";
import { getHTMLElement } from "../elements.ts";
import { getSaveData } from "../save-store.ts";
import { showToast } from "../utils.ts";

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
      showToast("❌ No save loaded yet.");
      return;
    }

    navigator.clipboard
      .writeText(formatSaveData(saveData))
      .then(() => {
        showToast("📋 JSON copied to clipboard.");
      })
      .catch(() => {
        showToast("❌ Copy failed.");
      });
  });

  // Download JSON file
  rawSaveJsonDataDownload.addEventListener("click", () => {
    const saveData = getSaveData();
    if (saveData === undefined) {
      showToast("❌ No save loaded yet.");
      return;
    }
    const blob = new Blob([formatSaveData(saveData)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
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
      value: "",
      language: "javascript", // using javascript for JSON syntax highlighting - for some reason folding doesn't work with json
      minimap: { enabled: false },
      theme: "vs-dark",
      fontSize: 14,
      lineNumbers: "on",
      renderWhitespace: "selection",
      formatOnPaste: true,
      formatOnType: false,
      wordWrap: "on",
      bracketPairColorization: { enabled: true },
      folding: true,
      foldingHighlight: true,
      showFoldingControls: "always",
      matchBrackets: "always",
      contextmenu: true,
      readOnly: true,
      find: {
        addExtraSpaceOnTop: false,
        autoFindInSelection: "never",
        seedSearchStringFromSelection: "always",
      },
    });
  } catch (error) {
    // Allow the next render to try again.
    editorPromise = undefined;
    console.error("Failed to initialize Monaco editor:", error);
    showToast("❌ Failed to initialize code editor");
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
