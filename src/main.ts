import { initActsDropdown } from "./components/acts-dropdown.ts";
import { initAreaFilter } from "./components/area-filter.ts";
import { initBackToTop } from "./components/back-to-top.ts";
import { getDLCFilter, initDLCDropdown } from "./components/dlc-dropdown.ts";
import { initFilterCheckboxes } from "./components/filter-checkboxes.ts";
import { initIconFallback } from "./components/icon-fallback.ts";
import { initItemModal } from "./components/item-modal.ts";
import { initManualMode } from "./components/manual-mode.ts";
import { initResetButton } from "./components/reset-button.ts";
import { initSaveFileWatcher } from "./components/save-file-watcher.ts";
import { initSaveHeader } from "./components/save-header.ts";
import { initTopbar } from "./components/topbar.ts";
import { initUploadModal } from "./components/upload-modal.ts";
import { initUploadOverlay } from "./components/upload-overlay.ts";
import { initCredits } from "./tabs/credits.ts";
import { initLogoLink } from "./tabs/logo-link.ts";
import { initMapTab } from "./tabs/map.ts";
import { initTabNavigation } from "./tabs/navigation.ts";
import { initProgressTab } from "./tabs/progress.ts";
import { initRawSaveData } from "./tabs/raw-save.ts";
import { initRenderTab, renderActiveTab } from "./tabs/render-tab.ts";

// Module scripts run once the document has been parsed, so the elements of the page exist.
function main() {
  initComponents();
  renderActiveTab();
}

function initComponents() {
  initRenderTab();

  // Top-nav
  initTopbar();
  initSaveHeader();
  initActsDropdown();
  initDLCDropdown();
  initAreaFilter(getDLCFilter());
  initFilterCheckboxes();
  initManualMode();
  initResetButton();
  initUploadOverlay();
  initSaveFileWatcher();
  initLogoLink();

  // Left-nav
  initTabNavigation();

  // Tabs
  initProgressTab();
  initMapTab();
  initRawSaveData();
  initCredits();

  // Other
  initUploadModal();
  initItemModal();
  initBackToTop();
  initIconFallback();
}

main();
