# Refactors

## 2026-12-21

An audit of every file in `src`, `scripts`, `probeMod`, `public/assets/css`, `index.html`, `docs` and the config files. The item data in `src/data` was only checked through the code that reads it. Items that the previous checklist (2026-12-20) already covered are not repeated. The items are grouped by area, and sorted by impact within each area.

### Save analysis (`src/analysis`)

- [x] **Decide whether a card is out of reach in `getCategoryView`**
  - Files: `src/analysis/category.ts`, `src/components/item-card.ts`
  - What: Set `CategoryCard.outOfReach` to `false` for a card that is `excludedByGroup`, and use `outOfReach` on its own in `createBadges` and `createItemCard`.
  - Why: `item-card.ts` computes `outOfReach && !excludedByGroup` twice, so the rule that an excluded item is never shown as out of reach lives in the view instead of in the analysis, where `getCategoryView` already decides `excludedByGroup`.
  - Impact: low

- [x] **Merge `scene-values.ts` into `save-context.ts`**
  - Files: `src/analysis/scene-values.ts`, `src/analysis/save-context.ts`
  - What: Move `SceneList`, `SceneValues` and `indexSceneList` next to `indexByName` and `getSceneValue` in `save-context.ts`, and delete `scene-values.ts`.
  - Why: `save-context.ts` is its only importer, and it already holds the other indexing helpers and the reader of scene values (`getSceneValue`).
  - Impact: low

- [ ] **Build `UNIQUE_ITEMS` from `ITEMS_BY_KEY`**
  - Files: `src/analysis/items.ts`
  - What: Build `ITEMS_BY_KEY` first with a loop that keeps the first item of each key, then set `UNIQUE_ITEMS = [...ITEMS_BY_KEY.values()]`.
  - Why: Two passes over the items compute `getItemKey` and deduplicate the same way. One map gives both, in the same order, and removes the IIFE.
  - Impact: low
  - Dropped: `[...map.values()]` fails `unicorn/prefer-iterator-to-array`, and `Iterator#toArray()` is not in the TypeScript lib of the project, so the current filter is simpler.

- [x] **Export the change type of `diff.ts`**
  - Files: `src/analysis/diff.ts`, `scripts/format-save.ts`
  - What: Export `Change<T>`, and type the parameters of `formatChanges` as `ReadonlyArray<Change<ItemResult>>` and `ReadonlyArray<Change<unknown>>`.
  - Why: `format-save.ts` imports the functions only to write `ReturnType<typeof diffAnalyses>`, which is harder to read than the type it stands for.
  - Impact: low

- [ ] **Simplify the journal case of `evaluateStatus`**
  - Files: `src/analysis/evaluate-item.ts`
  - What: Return `{ ...(kills >= item.required ? DONE : kills > 0 ? IN_PROGRESS : MISSING), value: kills }` once, instead of two returns that both add `value: kills`. Also inline `isTrue` in `isPlayerDataTestFulfilled` (`return (value === true) === test.value`).
  - Why: Removes repeated code in the most-read function of the analysis.
  - Impact: low
  - Dropped: the single return needs a nested ternary (`no-nested-ternary`) and the inlined comparison breaks `unicorn/no-chained-comparison`.

### Item schema (`src/types`)

- [x] **Require a non-empty Hornet description in the schema**
  - Files: `src/types/Item.ts`, `src/components/item-modal.ts`, `src/data/data.schema.json`
  - What: Make `hornetDescription` `z.string().min(1).optional()`, regenerate the schema, and drop the `item.hornetDescription.trim() !== ""` check in `showItemModal`.
  - Why: No data file has an empty one (checked), and the lint already rejects surrounding whitespace, so the runtime check guards against data that the schema could reject instead.
  - Impact: low

### App state and helpers (`src/app`)

- [x] **Fold `getHTMLElements` into `getHTMLElementsOfType`**
  - Files: `src/app/elements.ts`, `src/tabs/navigation.ts`
  - What: Use `getHTMLElementsOfType(document, ".tab", HTMLElement)` in `navigation.ts`, and inline the `querySelectorAll` call into `getHTMLElementsOfType`, removing the exported `getHTMLElements`.
  - Why: `navigation.ts` is its only outside caller, and the typed version also checks that every tab section is an `HTMLElement`.
  - Impact: low

- [x] **Move the reset of the manual marks into `manual-marks.ts`**
  - Files: `src/components/reset-button.ts`, `src/app/manual-marks.ts`
  - What: Add `resetManualMarks()` (clear, `refreshProgress`, toast) next to `clearManualItems`, as `clearSaveFile` already does for the save, so that `onClick` only confirms and calls one of the two.
  - Why: The two branches of the Reset button are handled at different levels: the save reset is a single call, while the manual reset is spelled out in the component.
  - Impact: low

### Components (`src/components`)

- [x] **Share the drag handling of the dropzone**
  - Files: `src/components/upload-modal.ts`
  - What: Add one `setDragOver(event, isOver)` helper that calls `preventDefault`, `stopPropagation` and toggles the `dragover` class, and use it in the `dragenter`/`dragover`, `dragleave` and `drop` listeners.
  - Why: The three listeners repeat the same three lines.
  - Impact: low

- [x] **Keep the save paths in one place**
  - Files: `index.html`, `src/components/upload-modal.ts`
  - What: Put each path in a `data-path` attribute of its platform button in `index.html`, next to the FAQ that shows the same paths, and read it in `initPlatformButtons` instead of `SAVE_PATHS`. Make the Steam Cloud button an `<a target="_blank" rel="noopener">` so it needs no code.
  - Why: The three save paths are written in both files, which can drift apart. The FAQ must stay static HTML for search engines, so the copy in the code is the one to remove.
  - Impact: low

- [x] **Name the table of contents' groups consistently**
  - Files: `src/components/toc.ts`, `src/styles/toc.css`
  - What: Rename `TocCategory`, `tocCategories`, `openTocCategory`, `openTocCategoryId`, `collapsedTocCategoryId`, `TocEntry.categoryId` and the `toc-category` class to use "group", as `TocGroup` (the input) and `progress.ts` already do.
  - Why: The same thing is called a group at the boundary and a category inside, while "category" is also the name of the sections inside a group.
  - Impact: low

### Tabs (`src/tabs`)

- [x] **Add the map filter checkboxes in one call**
  - Files: `src/tabs/map-pins.ts`
  - What: In `generateFilterCheckboxes`, build the labels first, then call `getMapFilters().replaceChildren(...labels)` once.
  - Why: It clears the container and then appends each label separately, while the pins of the same module were changed to one write.
  - Impact: low

- [x] **Rename the map selector**
  - Files: `index.html`, `src/tabs/map-selector.ts`
  - What: Rename `map-act-select` to `map-select`, `getMapActSelector` to `getMapSelector`, and the `aria-label` "Select map act" to "Select map" (the visible label already says "Select Map:", so the `aria-label` can also be removed).
  - Why: The selector also offers the Room Names map, which is not an act.
  - Impact: low

### Scripts (`scripts`)

- [x] **Give the merged guides an options object**
  - Files: `scripts/guides.ts`
  - What: Make `mergedGuide` take `(fileName, { label, section, description, title? })`, so the mini-bosses guide passes `title` instead of spreading the result and overriding it.
  - Why: `mergedGuide` takes three positional strings that can be swapped without a type error, which is what the previous checklist fixed for `renderPage`.
  - Impact: low

- [x] **Share the parsing of the positional arguments**
  - Files: `scripts/cli.ts`, `scripts/analyze.ts`, `scripts/diff.ts`, `scripts/compile-logic.ts`
  - What: Add `parseCommandLine(usage, positionalCount, options)` to `cli.ts`, which calls `parseArgs` and throws the usage unless there are exactly that many positionals.
  - Why: The three scripts repeat the same `parseArgs` call, the destructuring and the "missing or extra argument" check.
  - Impact: low

- [x] **Name the repeated strings of the guide pages**
  - Files: `scripts/render-guides.ts`
  - What: Add `SITE_NAME = "Silksong Tracker"` and ``HOME_PATH = `${BASE_PATH}/` ``, and use them for the copies of each (5 of the home link, and more of the name).
  - Why: The site name and the link to the tracker are each written several times in the templates.
  - Impact: low

### Tests

- [x] **Create the fake handle in `openPageWithFile`**
  - Files: `src/components/save-file-watcher.test.ts`
  - What: Make `openPageWithFile()` create the `FakeHandle` and return it with the watcher.
  - Why: 14 tests start with the same two lines that create a handle and pass it in.
  - Impact: low

- [x] **Remove the casts and the conditional expects of the analysis tests**
  - Files: `src/analysis/category.test.ts`, `src/analysis/areas.test.ts`, `src/analysis/reachability.test.ts`, `src/analysis/completion.test.ts`, `src/analysis/test-fixtures.ts`
  - What: Pass the changed fields to `flagItem` (e.g. `flagItem("first", { act: 2, group: "g" })`) instead of spreading and casting with `as Item`, and use `ACTS` for the act filters. In `areas.test.ts`, use `findItem` instead of `expect(item).toBeDefined()` followed by `if`. Move `getKey` of `reachability.test.ts` to `test-fixtures.ts` as `getItemKeyOfId`. Replace `new Set(shards.slice(0, 5))` with `new Set(shards)`, which is the same set.
  - Why: The casts hide type errors in the fixtures, and an `expect` inside an `if` silently passes when the condition is false.
  - Impact: low

- [x] **Share the item override of the data file tests**
  - Files: `scripts/check-item-data.test.ts`
  - What: Add `checkItem(overrides)`, which calls `checkDataFile(getDataFile([{ ...ITEM, ...overrides }]), FILE_PATH)`.
  - Why: Four tests repeat the same nested call to change one field.
  - Impact: low

### Styles (`src/styles`, `public/assets/css`)

- [x] **Replace the remaining colour literals with tokens**
  - Files: `src/styles/*.css`, `public/assets/css/guide.css`, `public/assets/css/tokens.css`
  - What: Use `color-mix()` of a token for the near-copies: `rgba(197, 100, 50, ...)` in `toc.css` is `--accent`, `rgba(215, 185, 138, 0.4)` in `guide.css` is `--gold`, `#6fcf73` is `--green`, and `#fff` in `guide.css` is `--ink-1`. Give the Steel Soul banner local custom properties for `#ccd5db` and `#596066`, which are each repeated 3 to 4 times in `topbar.css`. Add tokens for the repeated greys of the scrollbars (`#111`, `#555`, `#777`).
  - Why: About 40 hex and 50 `rgba()` literals are left after the previous checklist, and some of them are copies of a token with a slightly different value.
  - Impact: medium

- [x] **Share the radius tokens with the guide pages, and use them everywhere**
  - Files: `src/styles/base.css`, `public/assets/css/tokens.css`, `public/assets/css/guide.css`, `src/styles/*.css`
  - What: Move `--radius-lg`, `--radius-sm` and `--radius-xs` from `base.css` to `tokens.css`, use them for the `8px` and `10px` radii of `guide.css`, and add a token for the `6px` (7 rules) and `4px` (4 rules in `map.css`) radii.
  - Why: The radius tokens are only visible to the app, so `guide.css` repeats their values, and the two smallest radii have no token.
  - Impact: low

- [x] **Give labels and summaries the pointer cursor in one rule**
  - Files: `src/styles/base.css`, `src/styles/topbar.css`, `src/styles/progress.css`, `src/styles/map.css`, `src/styles/credits.css`
  - What: Add `label:has(input)`, `summary` and `input[type="checkbox"]` to the base rule for `a, button, select`, then remove `cursor: var(--cursor-image), pointer` from `.topbar-toggle`, `.dropdown-menu label`, `.filter-item`, `.credit-faq summary` and `input[type="checkbox"]`.
  - Why: The same declaration is repeated in 7 rules.
  - Impact: low

- [x] **Fix the selector of the badge icons**
  - Files: `src/styles/progress.css`
  - What: Replace `.missable-icon i` with `.out-of-reach-icon i` in the rule for the icons inside the badges, and check the lock badge in the browser.
  - Why: The missable badge is the text "!" and has no `<i>`, while the out-of-reach badge has a Font Awesome icon that the rule leaves out.
  - Impact: low

- [x] **Keep the rules of each component together**
  - Files: `src/styles/base.css`, `src/styles/progress.css`, `src/styles/modals.css`, `src/styles/toc.css`
  - What: Move `.toast` from the top of `base.css` (before `:root`) to `modals.css`. In `progress.css`, put the card states (`.done`, `.accepted`, `.unlocked`, `.locked`, `.unobtainable`) and the `.main-stats` rules together. Put `.info-link` next to `.info-link-wrapper`, and the legend rules of `toc.css` after the container.
  - Why: Related rules are spread through the files, which makes it easy to miss one when changing a component.
  - Impact: low

- [x] **Stop dragging images in one way**
  - Files: `src/app/elements.ts`, `src/styles/pan-zoom.css`, `index.html`, `src/components/pan-zoom.ts`
  - What: Keep the `dragstart` listener of `attachPanZoom` (which covers every image inside a viewport) and remove `img.draggable = false` from `createImage`, `draggable="false"` from `#world-map` and `-webkit-user-drag: none` from `.pan-zoom-image`, after checking in Chrome and Firefox that the maps still cannot be dragged.
  - Why: Three mechanisms do the same thing for the same images.
  - Impact: low
  - Note: `img.draggable = false` stays in `createImage`, since most of its images (cards, modal, credits) are outside a pan-zoom viewport.

- [x] **Remove the extra wrapper of the world map**
  - Files: `index.html`, `src/styles/map.css`
  - What: Remove `#world-map-inner` and its rule, so that `#map-pins-overlay` is positioned against `#world-map-stage`, which is already `position: absolute`. Check the pins in the browser.
  - Why: The wrapper only exists to set `position: relative`, which the stage already provides.
  - Impact: low

### Page (`index.html`)

- [x] **Rename the sidebar link class and remove the stale comment**
  - Files: `index.html`, `src/styles/sidebar.css`
  - What: Rename `.sidebar-wiki-btn` to `.sidebar-link-btn`, since the Guides link uses it too, and remove the `<!-- Actions: horizontal icons -->` comment, which sits above the text links and not the icons.
  - Why: The names describe what the elements used to be.
  - Impact: low

### Probe mod (`probeMod`)

- [x] **Write the journal entries with Newtonsoft.Json**
  - Files: `probeMod/WhatDidIPickUp.cs`
  - What: Build each entry as a `JObject` with its keys in sorted order and print it with `ToString(Formatting.Indented)`, then remove `ToJsonString` and the string concatenation. `Newtonsoft.Json` is already referenced by the project file.
  - Why: The hand-written JSON needs its own escaping function and a special case for the `mode` line, and about 40 lines become about 15.
  - Impact: low

- [x] **Remove the unused parameters and the redundant comments of the mod**
  - Files: `probeMod/WhatDidIPickUp.cs`
  - What: Remove the unused `__instance` parameters of the four `PlayerData` postfixes (Harmony does not require them), the `isManualRestore = false` in `Awake` (it is the default), and the comments that repeat the next line (`// Keybinds`, `// Logger`, `// Game data`).
  - Why: Less code to read, with no change in behaviour.
  - Impact: low
