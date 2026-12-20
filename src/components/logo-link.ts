import { getHTMLElement } from "../app/elements.ts";
import { mainElement } from "../app/page-elements.ts";
import { DEFAULT_TAB } from "../tabs/render-tab.ts";
import { openTab } from "./sidebar-items.ts";

const logoLink = getHTMLElement("logo-link");

export function initLogoLink(): void {
  logoLink.addEventListener("click", (e) => {
    // Following the link would reload the page, which can lose the loaded save.
    e.preventDefault();

    openTab(DEFAULT_TAB);
    mainElement.scrollTop = 0;
  });
}
