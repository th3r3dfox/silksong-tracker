// The elements of the page that more than one module uses. They are kept out of "elements.ts" so
// that its helpers can be imported without the page.

import { getHTMLElement, getHTMLElementOfType } from "./elements.ts";

export const dropzone = getHTMLElement("dropzone");
export const uploadOverlay = getHTMLElement("upload-overlay");
export const worldMap = getHTMLElementOfType("world-map", HTMLImageElement);
export const mainElement = getHTMLElement("main");
