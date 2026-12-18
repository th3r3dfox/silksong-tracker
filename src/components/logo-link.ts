import { getHTMLElement } from "../elements.ts";
import { clearAllData } from "../save-data.ts";

const logoLink = getHTMLElement("logo-link");

export function initLogoLink(): void {
  logoLink.addEventListener("click", (e) => {
    e.preventDefault();
    clearAllData();
  });
}
