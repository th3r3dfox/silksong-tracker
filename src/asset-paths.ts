import { BASE_PATH } from "./constants.ts";

export function resolveIconSrc(icon: string | undefined): string {
  const clean = (icon ?? "").trim();
  if (clean === "") {
    return "";
  }

  if (clean.startsWith("http") || clean.startsWith("/")) {
    return clean;
  }

  if (clean.startsWith("assets/")) {
    return `${BASE_PATH}/${clean}`;
  }

  return `${BASE_PATH}/assets/${clean}`;
}

export function resolveMapImageSrc(src: string): string {
  const clean = src.trim();
  if (clean === "") {
    return "";
  }

  if (clean.startsWith("http") || clean.startsWith("/")) {
    return clean;
  }

  return `${BASE_PATH}/${clean}`;
}
