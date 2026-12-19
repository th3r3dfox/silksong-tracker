import { getHTMLElement } from "../app/elements.ts";

const topbar = getHTMLElement("topbar");

/** The topbar grows when its controls wrap, so fixed elements below it need its real height. */
export function initTopbar(): void {
  const observer = new ResizeObserver(() => {
    document.documentElement.style.setProperty(
      "--topbar-rendered-height",
      `${topbar.offsetHeight}px`,
    );
  });
  observer.observe(topbar);
}
