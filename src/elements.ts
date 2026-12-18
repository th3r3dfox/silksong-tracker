import { assertIs, assertNotNull } from "complete-common";

/** Helper function to get an HTML element and throw an error if it does not exist. */
export function getHTMLElement(id: string): HTMLElement {
  const element = document.querySelector(`#${id}`);
  assertNotNull(element, `Failed to get HTML element with id: ${id}`);
  assertIs(
    element,
    HTMLElement,
    `The element with an id of "${id}" is not an HTML element.`,
  );
  return element;
}

/**
 * Helper function to get an HTML input element and throw an error if it does not exist or if it is
 * not an input element.
 */
export function getHTMLInputElement(id: string): HTMLInputElement {
  const element = getHTMLElement(id);
  assertIs(
    element,
    HTMLInputElement,
    `The element with an id of "${id}" is not an input element.`,
  );
  return element;
}

/**
 * Helper function to get an HTML element of a specific type and throw an error if it is not one.
 */
export function getHTMLElementOfType<T extends HTMLElement>(
  id: string,
  type: new () => T,
): T {
  const element = getHTMLElement(id);
  assertIs(
    element,
    type,
    `The element with an id of "${id}" is not a ${type.name}.`,
  );
  return element;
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

export const dropzone = getHTMLElement("dropzone");
export const tocList = getHTMLElement("toc-list");
export const uploadOverlay = getHTMLElement("uploadOverlay");
export const worldMap = getHTMLElementOfType("worldMap", HTMLImageElement);
export const mainElement = getHTMLElement("main");
