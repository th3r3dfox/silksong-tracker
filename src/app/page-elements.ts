// The elements of the page that more than one module uses. They are kept out of "elements.ts" so
// that its helpers can be imported without the page.

import { lazyHTMLElement } from "./elements.ts";

export const getDropzone = lazyHTMLElement("dropzone");
export const getWorldMap = lazyHTMLElement("world-map", HTMLImageElement);
export const getMainElement = lazyHTMLElement("main");
