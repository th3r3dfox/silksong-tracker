import { lazyHTMLElement } from "../app/elements.ts";
import { getMainElement } from "../app/page-elements.ts";
import { DEFAULT_TAB, openTab } from "./navigation.ts";

const getLogoLink = lazyHTMLElement("logo-link");

export function initLogoLink(): void {
  getLogoLink().addEventListener("click", (e) => {
    // Following the link would reload the page, which can lose the loaded save.
    e.preventDefault();

    openTab(DEFAULT_TAB);
    getMainElement().scrollTop = 0;
  });
}
