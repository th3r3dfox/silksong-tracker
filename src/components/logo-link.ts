import { logoLink } from "../elements.ts";
import { clearAllData } from "../save-data.ts";

export function initLogoLink(): void {
  logoLink.addEventListener("click", (e) => {
    e.preventDefault();
    clearAllData();
  });
}
