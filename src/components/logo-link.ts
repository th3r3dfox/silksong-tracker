import { getHTMLElement } from "../app/elements.ts";
import { clearSaveFile } from "./save-file-watcher.ts";

const logoLink = getHTMLElement("logo-link");

export function initLogoLink(): void {
  logoLink.addEventListener("click", (e) => {
    e.preventDefault();
    clearSaveFile();
  });
}
