import { assertIs, assertNotNull } from "complete-common";

/** Helper function to get an HTML element of a type and throw an error if it is not one. */
function getHTMLElementOfType<T extends HTMLElement>(
  id: string,
  type: new () => T,
): T {
  const element = document.querySelector(`#${CSS.escape(id)}`);
  assertNotNull(element, `Failed to get HTML element with id: ${id}`);
  assertIs(
    element,
    type,
    `The element with an id of "${id}" is not a ${type.name}.`,
  );
  return element;
}

/**
 * Returns a function that looks up an element when it is first called and then returns the same
 * one, so that modules can be imported before the page is ready (such as in tests).
 */
export function lazyHTMLElement(id: string): () => HTMLElement;
export function lazyHTMLElement<T extends HTMLElement>(
  id: string,
  type: new () => T,
): () => T;
export function lazyHTMLElement(
  id: string,
  type?: new () => HTMLElement,
): () => HTMLElement {
  // `HTMLElement` is read inside the function, since it does not exist in tests that import a
  // module without calling it.
  return lazy(() => getHTMLElementOfType(id, type ?? HTMLElement));
}

/** Returns a function that calls `get` on its first call and then returns the same value. */
export function lazy<T>(get: () => T): () => T {
  let value: { readonly current: T } | undefined;
  return () => {
    value ??= { current: get() };
    return value.current;
  };
}

export function getHTMLElements(
  parentElement: Document | Element,
  selector: string,
): readonly Element[] {
  const nodeListOfElement = parentElement.querySelectorAll(selector);

  // The spread operator does not convert to an array.
  // eslint-disable-next-line unicorn/prefer-spread
  return Array.from(nodeListOfElement);
}

/** Helper function to get elements of a specific type and throw an error if one is not. */
export function getHTMLElementsOfType<T extends HTMLElement>(
  parentElement: Document | Element,
  selector: string,
  type: new () => T,
): readonly T[] {
  return getHTMLElements(parentElement, selector).map((element) => {
    assertIs(
      element,
      type,
      `An element matching "${selector}" is not a ${type.name}.`,
    );
    return element;
  });
}

/** Creates an element with a class (if not empty) and children (elements or text). */
export function createElement<K extends keyof HTMLElementTagNameMap>(
  tagName: K,
  className: string,
  ...children: ReadonlyArray<Node | string>
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tagName);
  if (className !== "") {
    element.className = className;
  }
  element.append(...children);
  return element;
}

/** Creates a link that opens in a new tab. */
export function createExternalLink(
  href: string,
  className: string,
  text: string,
): HTMLAnchorElement {
  const link = createElement("a", className, text);
  link.href = href;
  link.target = "_blank";
  link.rel = "noopener";
  return link;
}

/** Creates a Font Awesome icon, such as "fa-arrow-up". */
export function createIcon(name: string): HTMLElement {
  return createElement("i", `fa-solid ${name}`);
}

/** Creates an image that cannot be dragged, such as a map or the icon of a pin. */
export function createImage(
  src: string,
  className: string,
  alt = "",
): HTMLImageElement {
  const img = createElement("img", className);
  img.src = src;
  img.alt = alt;
  img.draggable = false;
  return img;
}

/**
 * Calls the function now if the image has loaded, or once it loads. A broken image also counts as
 * complete, but has no size, so it waits for the next image that loads.
 */
export function whenImageLoaded(img: HTMLImageElement, fn: () => void): void {
  if (img.complete && img.naturalWidth > 0) {
    fn();
  } else {
    img.addEventListener("load", fn, { once: true });
  }
}
