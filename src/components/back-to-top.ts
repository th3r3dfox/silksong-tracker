import { lazyHTMLElement } from "../app/elements.ts";
import { getMainElement } from "../app/page-elements.ts";

const getBackToTop = lazyHTMLElement("back-to-top");

export function initBackToTop(): void {
  const backToTop = getBackToTop();
  const mainElement = getMainElement();

  backToTop.addEventListener("click", () => {
    mainElement.scrollTo({
      top: 0,
      behavior: "instant",
    });
  });

  // Once the user has scrolled away from the top of the page, show this element. (And hide it when
  // the user has scrolled back to the top.)
  mainElement.addEventListener("scroll", () => {
    const scrollPosition = mainElement.scrollTop;
    backToTop.classList.toggle("show", scrollPosition > 300);
  });
}
