// The elements of the page that more than one module uses.

import { lazyHTMLElement } from "./elements.ts";

export const getDropzone = lazyHTMLElement("dropzone");
export const getWorldMap = lazyHTMLElement("world-map", HTMLImageElement);
export const getMainElement = lazyHTMLElement("main");
