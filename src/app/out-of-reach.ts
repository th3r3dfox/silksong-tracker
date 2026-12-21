import type { SaveAnalysis } from "../analysis/analyze-save.ts";
import type { getOutOfReachItemKeys } from "../analysis/reachability.ts";
import { getActiveAnalysis } from "./active-analysis.ts";
import { runInBackground } from "./async.ts";
import { notifyReachabilityLoaded } from "./events.ts";
import { getLoadedSave } from "./save-store.ts";

/** The logic is large, so it is only downloaded once there is progress to show. */
let getKeys: typeof getOutOfReachItemKeys | undefined;
let loading = false;

/** A new analysis is built whenever the save or the marks change, so the keys never get stale. */
const cache = new WeakMap<SaveAnalysis, ReadonlySet<string>>();

async function loadReachability() {
  loading = true;
  try {
    const reachability = await import("../analysis/reachability.ts");
    getKeys = reachability.getOutOfReachItemKeys;
  } finally {
    // If the download failed, the next render tries again.
    loading = false;
  }
  notifyReachabilityLoaded();
}

/**
 * The keys of the items that the active analysis cannot reach yet, computed once per analysis.
 * Undefined when there is no progress to show, or while the logic is being downloaded.
 */
export function getActiveOutOfReachKeys(): ReadonlySet<string> | undefined {
  const analysis = getActiveAnalysis();
  if (analysis === undefined) {
    return undefined;
  }

  if (getKeys === undefined) {
    if (!loading) {
      runInBackground(
        loadReachability(),
        "Failed to load the reachability logic",
      );
    }
    return undefined;
  }

  let keys = cache.get(analysis);
  if (keys === undefined) {
    keys = getKeys(analysis, getLoadedSave()?.context);
    cache.set(analysis, keys);
  }
  return keys;
}
