import { createImage, lazyHTMLElement } from "../app/elements.ts";
import { onProgressChanged } from "../app/events.ts";
import { getLoadedSave } from "../app/save-store.ts";
import { getAssetSrc } from "../asset-paths.ts";
import { formatPlayTime } from "../strings.ts";

const getShardsValue = lazyHTMLElement("shards-value");
const getRosariesValue = lazyHTMLElement("rosaries-value");
const getPlaytimeValue = lazyHTMLElement("playtime-value");
const getModeBanner = lazyHTMLElement("mode-banner");
const getCompletionValue = lazyHTMLElement("completion-value");

export function initSaveHeader(): void {
  onProgressChanged(renderSaveHeader);
}

/** Shows the stats and mode of the loaded save in the header, or resets them. */
function renderSaveHeader() {
  const shardsValue = getShardsValue();
  const rosariesValue = getRosariesValue();
  const playtimeValue = getPlaytimeValue();
  const modeBanner = getModeBanner();
  const completionValue = getCompletionValue();

  const analysis = getLoadedSave()?.analysis;
  const stats = analysis?.stats;
  if (analysis === undefined || stats === undefined) {
    modeBanner.classList.add("hidden");
    modeBanner.replaceChildren();
    completionValue.textContent = "0%";
    playtimeValue.textContent = formatPlayTime(0);
    rosariesValue.textContent = "0";
    shardsValue.textContent = "0";
    return;
  }

  completionValue.textContent = `${stats.completionPercent}%`;
  playtimeValue.textContent = formatPlayTime(stats.playTimeSeconds);
  rosariesValue.textContent = stats.rosaries.toString();
  shardsValue.textContent = stats.shellShards.toString();

  const isSteelSoul = analysis.mode === "steel";
  if (isSteelSoul) {
    const icon = createImage(
      getAssetSrc("icons/Steel_Soul_Icon.png"),
      "mode-icon",
      "Steel Soul",
    );
    modeBanner.replaceChildren(icon, " STEEL SOUL SAVE LOADED");
  } else {
    modeBanner.replaceChildren("NORMAL SAVE LOADED");
  }
  modeBanner.classList.remove("hidden");
  modeBanner.classList.toggle("steel", isSteelSoul);
}
