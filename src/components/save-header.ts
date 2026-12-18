import type { SaveAnalysis } from "../analysis/analyze-save.ts";
import { getAssetSrc } from "../asset-paths.ts";
import { createElement, getHTMLElement } from "../elements.ts";

const shardsValue = getHTMLElement("shards-value");
const rosariesValue = getHTMLElement("rosaries-value");
const playtimeValue = getHTMLElement("playtime-value");
const modeBanner = getHTMLElement("mode-banner");
const completionValue = getHTMLElement("completion-value");

/** Shows the stats and mode of the loaded save in the header, or resets them. */
export function renderSaveHeader(analysis: SaveAnalysis | undefined): void {
  const stats = analysis?.stats;
  if (stats === undefined) {
    modeBanner.classList.add("hidden");
    modeBanner.replaceChildren();
    completionValue.textContent = "0%";
    playtimeValue.textContent = "0h 00m";
    rosariesValue.textContent = "0";
    shardsValue.textContent = "0";
    return;
  }

  completionValue.textContent = `${stats.completionPercent}%`;
  const hours = Math.floor(stats.playTimeSeconds / 3600);
  const mins = Math.floor((stats.playTimeSeconds % 3600) / 60);
  playtimeValue.textContent = `${hours}h ${mins.toString().padStart(2, "0")}m`;
  rosariesValue.textContent = stats.rosaries.toString();
  shardsValue.textContent = stats.shellShards.toString();

  const isSteelSoul = analysis?.mode === "steel";
  if (isSteelSoul) {
    const icon = createElement("img", "mode-icon");
    icon.src = getAssetSrc("icons/Steel_Soul_Icon.png");
    icon.alt = "Steel Soul";
    modeBanner.replaceChildren(icon, " STEEL SOUL SAVE LOADED");
  } else {
    modeBanner.replaceChildren("NORMAL SAVE LOADED");
  }
  modeBanner.classList.remove("hidden");
  modeBanner.classList.toggle("steel", isSteelSoul);
}
