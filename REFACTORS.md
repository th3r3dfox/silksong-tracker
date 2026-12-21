# Refactors

## 2026-12-20

An audit of every file in `src`, `scripts`, `probeMod`, `public/assets/css`, `index.html` and the config files. The item data in `src/data` was only checked through the code that reads it. The items are grouped by area, and sorted by impact within each area.

### Build and repository

- [x] **Remove the committed build of the probe mod, or rebuild it**
  - Files: `probeMod/WhatDidIPickUp.dll`, `.gitignore`, `docs/overview.md`
  - What: Delete the DLL from git and ignore it, since `docs/overview.md` already explains how to build it with `dotnet build`. If a ready-made download is wanted, attach it to a GitHub release instead.
  - Why: The DLL was last committed in `cea61b8` (2025-10-30), but `WhatDidIPickUp.cs` has changed in four commits since then (most recently `951f6d7`). Anyone who uses the committed binary gets a mod that does not match its source (for example, without the JSON escaping of `cca2e85`).
  - Impact: medium

- [x] **Run every script through `runScript`**
  - Files: `scripts/generate-guides.ts`, `scripts/generate-schema.ts`
  - What: Wrap `main` in `runScript` from `scripts/cli.ts`, as `analyze.ts`, `diff.ts` and `compile-logic.ts` already do, and use the async `complete-node` file helpers in `generate-guides.ts` instead of `node:fs` sync calls.
  - Why: These two scripts print a raw stack trace on failure while the others print a clean message, and `generate-guides.ts` is the only script that uses `node:fs` directly.
  - Impact: low

- [x] **Convert `vite.config.js` to TypeScript**
  - Files: `vite.config.js`, `scripts/tsconfig.json`
  - What: Rename it to `vite.config.ts` (Vite supports this natively) so that it is type-checked like the other source files.
  - Why: It imports `src/constants.ts` and needs an ESLint disable comment to do so. As a `.ts` file, the import and the config would be type-checked.
  - Impact: low

### Save analysis (`src/analysis`)

- [x] **Use strict objects in the schema of the hand-written logic files**
  - Files: `src/analysis/logic-schema.ts`
  - What: Use `z.strictObject` instead of `z.object` in `leafKind`, `fieldValuesSchema`, `sceneFlagSchema`, `crestSlotSchema` and the `scale` member of `anyOfMemberSchema`. `src/types/Item.ts` already does this for the item data.
  - Why: `leaves.json` is edited by hand, and `z.object` drops unknown keys without an error. A typo in an optional key (for example `"ofset"` for `offset`) passes validation, and the leaf is then read with the wrong count. That would mark items as reachable or out of reach without any error.
  - Impact: medium

- [x] **Compute whether an item is obtained only once in `getCategoryView`**
  - Files: `src/analysis/category.ts`
  - What: Keep the `obtained` flag that the first `map` computes, and pass it on to `sumByGroup` (for example through a `Map<Item, boolean>`) instead of calling `isObtainedIn` again. `getObtainedGroups` can also reuse it.
  - Why: Every render calls `isObtainedIn` (and so `getItemKey`, which builds a string) up to three times per item. It is not slow today, but it repeats work on the hottest path of the Progress tab.
  - Impact: low

- [x] **Cache the results of items when no save is loaded**
  - Files: `src/analysis/analyze-save.ts`
  - What: Build the results with `evaluateItem(item, undefined)` once, in a `Map` keyed by item, and return those from `getItemResultIn` when there is no analysis.
  - Why: Without a save, every render of every card evaluates the item again, although the result never changes.
  - Impact: low

- [x] **Share the loop that builds a record of item results**
  - Files: `src/analysis/analyze-save.ts`
  - What: Extract a helper such as `mapUniqueItems((item, key) => ItemResult)` that both `analyzeSave` and `analyzeManualMarks` use.
  - Why: The two functions repeat the same loop over `UNIQUE_ITEMS` that fills a `Record<string, ItemResult>`.
  - Impact: low

- [x] **Inline `getCompletionItems`**
  - Files: `src/analysis/completion.ts`
  - What: Move the loop of `getCompletionItems` into the initializer of `COMPLETION_PERCENTS`, which is its only caller.
  - Why: It removes one function and its intermediate array of `{ item, percent }` objects.
  - Impact: low

### App state and helpers (`src/app`)

- [x] **Add a helper that reads a stored value from a fixed list**
  - Files: `src/app/storage.ts`, `src/components/acts-dropdown.ts`, `src/components/area-filter.ts`, `src/tabs/navigation.ts`
  - What: Add `readStoredChoice(value, choices)` to `storage.ts`, which returns the stored string if it is one of `choices`, and otherwise `undefined`. Use it in `getStoredArea` and `getStoredActiveTab`. `getStoredActs` can use a matching array version.
  - Why: Three modules repeat the same "read, check with `includes`, fall back" steps, each slightly differently.
  - Impact: low

- [x] **Move `copyToClipboard` out of the toast module**
  - Files: `src/app/toast.ts`, `src/components/upload-modal.ts`, `src/tabs/raw-save.ts`
  - What: Move `copyToClipboard` and `writeToClipboard` into their own `src/app/clipboard.ts`, which imports `showToast`.
  - Why: `toast.ts` should only show messages. The clipboard code ended up there because it shows a toast, which makes it hard to find.
  - Impact: low

- [x] **Replace the overloads of `lazyHTMLElement` with a default type parameter**
  - Files: `src/app/elements.ts`
  - What: Use a single signature `lazyHTMLElement<T extends HTMLElement = HTMLElement>(id, type?)`, and make `getHTMLElement(id)` call `getHTMLElementOfType(id, HTMLElement)`.
  - Why: That removes two overload signatures and the duplicate `assertIs` of `getHTMLElement`.
  - Impact: low

- [x] **Use one result type for operations that can fail**
  - Files: `src/save-parser.ts`, `src/app/save-data.ts`
  - What: Define a generic `Result<T, E>` type (`{ value: T; error?: undefined } | { value?: undefined; error: E }`), and use it for `ParseResult`, the return type of `readSilksongSave` and `SaveFileResult`.
  - Why: The same union shape is written out three times, and the inline version in `readSilksongSave` takes 10 lines.
  - Impact: low

### Components (`src/components`)

- [x] **Merge the checkbox components into `initStoredCheckbox`**
  - Files: `src/components/show-only-missing.ts`, `src/components/show-spoilers.ts`, `src/components/manual-mode.ts`, `src/components/stored-checkbox.ts`
  - What: Make `initStoredCheckbox` take the element ID and return a getter for the checked state (or a small `{ isChecked }` object). That makes `show-only-missing.ts` about 3 lines long, or lets it merge into a single `filters.ts` with `show-spoilers.ts`.
  - Why: `show-only-missing.ts` and `show-spoilers.ts` are almost the same file, and each declares its own lazy element and `isX()` getter.
  - Impact: low

- [x] **Delegate the click events of the table of contents**
  - Files: `src/components/toc.ts`
  - What: Add one `click` listener to `#toc-list` in an init function, and find the heading from the link (for example through a `WeakMap<HTMLAnchorElement, HTMLElement>`). Store the ID of its category in `TocEntry`, so that `highlightTocEntry` no longer needs `tocCategories.find(... contains ...)`.
  - Why: Each rebuild adds a listener to every link. Each scroll-spy update also searches the categories with `Node.contains`. `item-card.ts` and `map-pins.ts` already use delegation like this.
  - Impact: low

- [x] **Share the code that starts watching a file handle**
  - Files: `src/components/save-file-watcher.ts`
  - What: Extract `watchHandle(handle): FilePoller` (`createPoller` followed by `setWatchedFile`), which `loadFromHandle` and `restoreStoredHandle` both call. Also read the file in `loadStoredSave` with the existing `getFile` helper.
  - Why: The two code paths repeat the same setup steps, and `loadStoredSave` is the only reader that calls `handle.getFile()` directly.
  - Impact: low

- [x] **Render the empty header from default stats**
  - Files: `src/components/save-header.ts`
  - What: Add a `const EMPTY_STATS` with zeroes, and render `stats ?? EMPTY_STATS` with a single set of `textContent` assignments.
  - Why: The reset branch writes the four values again by hand, and they can drift from the ones in the main branch (and from the defaults in `index.html`).
  - Impact: low

- [x] **Simplify the centering math of the map viewer**
  - Files: `src/components/item-modal.ts`
  - What: Write `view.x = img.naturalWidth * view.scale * (0.5 - mapViewer.x)`, and the same for `y`.
  - Why: The current expression computes the same value in two terms.
  - Impact: low

### Tabs (`src/tabs`)

- [x] **Simplify the sidebar click handler**
  - Files: `src/tabs/navigation.ts`
  - What: In `initTabNavigation`, add a closure for each button that reads its own `dataset["tab"]`, instead of narrowing `currentTarget` with three assertions in `onSidebarItemClick`. Check the tab with a shared `isTab` helper, which `getStoredActiveTab` (or the storage helper above) can also use.
  - Why: That removes about 15 lines of assertions for a value that is already known when the listener is added.
  - Impact: low

- [x] **Add the map pins in one call**
  - Files: `src/tabs/map-pins.ts`
  - What: Collect the pins in an array, and call `getMapPinsOverlay().replaceChildren(...pins)` once, instead of clearing the overlay and then calling `append` for each pin. Check `mapViewer` and the selected map before the fuzzy search, which is the most expensive filter.
  - Why: Each keystroke in the search box rebuilds every pin, and this makes that one DOM write.
  - Impact: low

- [x] **Add a helper for external links**
  - Files: `src/app/elements.ts`, `src/tabs/credits.ts`, `src/components/item-modal.ts`
  - What: Add `createExternalLink(href, text, className)`, which sets `target="_blank"` and `rel="noopener"`.
  - Why: Two modules repeat the same four lines, and a new link could leave out `rel`.
  - Impact: low

- [x] **Track the editor's shown save with a single variable**
  - Files: `src/tabs/raw-save.ts`
  - What: Replace `shownSaveData` and `isSaveDataShown` with one variable, for example `let shown: { rawSave: LoadedSave["rawSave"] | undefined } | undefined`.
  - Why: The two variables only make sense together.
  - Impact: low

### Scripts (`scripts`)

- [x] **Give the page render functions an options object**
  - Files: `scripts/render-guides.ts`
  - What: Pass `{ title, description, url, jsonLD, main }` to `renderPage` and `renderHead` as one object, instead of 5 or 6 positional arguments.
  - Why: Three of those arguments are strings, which can be swapped by mistake without a type error.
  - Impact: low

- [x] **Find the title of a data file by its name**
  - Files: `scripts/guides.ts`
  - What: In `getGroupTitle`, use `CATEGORY_GROUPS.find((group) => group.name === fileName)` instead of comparing the `categories` arrays by reference.
  - Why: It is clearer, and it does not depend on `DATA_FILES` and `CATEGORY_GROUPS` sharing the same array objects.
  - Impact: low

- [x] **Share the path of the placeholder icon**
  - Files: `scripts/check-item-data.ts`, `src/components/icon-fallback.ts`, `src/asset-paths.ts`
  - What: Export `PLACEHOLDER_ICON_PATH = "icons/placeholder.png"` from `asset-paths.ts`, and use it in both places.
  - Why: The lint check and the runtime fallback must name the same file, but each has its own copy of the string.
  - Impact: low

### Tests

- [x] **Move the analysis fixture into `test-fixtures.ts`**
  - Files: `src/analysis/category.test.ts`, `src/tabs/category-section.test.ts`, `src/analysis/reachability.test.ts`, `src/analysis/test-fixtures.ts`
  - What: Export one `analysisWith(results, mode?)` from `test-fixtures.ts`, and remove the three local copies. Also add a `sceneItem` fixture next to `flagItem` there, or make `flagItem` take a type.
  - Why: Each of the three test files builds a fake `SaveAnalysis` with its own version of the same helper. A change to `ItemResult` has to be made in all three.
  - Impact: medium

### Styles (`src/styles`, `public/assets/css`)

- [x] **Add tokens for the fonts and use them everywhere**
  - Files: `public/assets/css/tokens.css`, `src/styles/*.css`, `public/assets/css/guide.css`
  - What: Add `--font-display: "TrajanPro", serif` and `--font-body: "Inter", sans-serif`, and replace the 16 copies of `"TrajanPro", serif` and the copies of `"Inter", sans-serif`.
  - Why: The font stacks are repeated in almost every stylesheet.
  - Impact: medium

- [x] **Replace the hard-coded colours with tokens**
  - Files: `src/styles/*.css`, `public/assets/css/tokens.css`
  - What: Replace the literal colours that duplicate a token with the token, or with `color-mix()` of a token: `rgba(255, 77, 77, ...)` with `--red`, `rgba(46, 204, 113, ...)` with `--green`, `rgba(241, 196, 15, ...)` with `--yellow`, and `#fff`/`white` with `--ink-1`. Add tokens for the colours that are repeated but have none: the greys of `modals.css` and the toast (`#1a1a1a`, `#242424`, `#333`, `#444`), the second red (`#ff6b6b`, `#d22`), and the orange accent variants (`#e07b31`, `#e38b48`, `#e3b47b`, `rgba(255, 153, 51, ...)`).
  - Why: About 140 colour literals are spread over 10 stylesheets, and several are near-copies of existing tokens. A change to the palette misses them.
  - Impact: medium

- [x] **Use the radius tokens**
  - Files: `src/styles/*.css`
  - What: Replace the literal `12px`, `10px` and `8px` radii with `--radius-lg`, `--radius-sm` and a new `--radius-xs`.
  - Why: `--radius-lg` and `--radius-sm` exist in `base.css`, but only `raw-save.css` and `credits.css` use them.
  - Impact: low

- [x] **Inherit the font and cursor of form controls once**
  - Files: `src/styles/base.css`, `src/styles/*.css`
  - What: Add `button, input, select { font: inherit; }`, and add `select` to the base rule that gives `a, button` the pointer cursor. Then remove the `font-family` declarations of buttons and selects, and the `cursor: var(--cursor-image), pointer` of `.dropdown-toggle` (a button and a select), `.map-controls select`, `#back-to-top`, `.manual-info-btn`, `.modal-close`, `.btn-small` and `.rawsave-btn`.
  - Why: `base.css` already gives every `button` the pointer cursor, so most of these rules have no effect, and the rest are only needed because `select` is not in the base rule.
  - Impact: low

- [x] **Share the glow of the card badges**
  - Files: `src/styles/progress.css`
  - What: Give `.upgrade-icon`, `.missable-icon`, `.exclusive-icon` and `.out-of-reach-icon` a `--badge-glow` custom property, and write the `text-shadow`, `filter` and `box-shadow` of the normal and hover states once using it.
  - Why: `.exclusive-icon` and its hover state repeat four declarations of the shared rules, only to change their colour.
  - Impact: low

- [x] **Use the z-index scale inside the cards and the map**
  - Files: `src/styles/progress.css`, `src/styles/map.css`, `src/styles/toc.css`, `src/styles/modals.css`
  - What: Replace the literal `z-index` values (`1`, `2`, `3`, `5`, `10`) with named layers, as `base.css` already does for the page.
  - Why: The page uses named layers, but the cards, pins and legend use numbers with no stated order.
  - Impact: low

- [x] **Remove the duplicate hiding of the mode banner**
  - Files: `src/styles/topbar.css`, `src/components/save-header.ts`
  - What: Keep either the `hidden` class that `save-header.ts` toggles or the `#mode-banner:empty` rule, not both.
  - Why: Two mechanisms hide the same element.
  - Impact: low
