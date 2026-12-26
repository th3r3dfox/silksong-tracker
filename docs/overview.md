# Silksong Tracker - Technical Overview

## Overview

Silksong Tracker is a browser-based web application that analyzes and visualizes save files from _Hollow Knight: Silksong_. It decodes encrypted `.dat` files locally in the browser, extracts progression data, and displays it in an interactive interface. All operations occur locally, ensuring privacy and data safety.

## Architecture

The project is entirely client-side, structured as follows:

```txt
silksong-tracker/
│
├── index.html              # Main UI and layout
│
├── src/
│   ├── main.ts             # Entry point that initializes every component
│   ├── styles/             # Styles of the app, by area (the guide pages use "public/assets/css/guide.css", and both use the fonts and colours of "public/assets/css/tokens.css")
│   ├── save-decoder.ts     # Binary decoding and AES decryption
│   ├── save-parser.ts      # Save validation with Zod
│   ├── analysis/           # Turns a save into the status of every item (no DOM)
│   ├── app/                # State of the app, and helpers for the DOM and the browser
│   ├── components/         # Header, sidebar, modals and other UI pieces
│   ├── tabs/               # Progress, Map, Raw Save and Credits tabs
│   ├── types/              # Zod schema and types of the data files
│   └── data/
│       ├── main.json       # Database of items, upgrades, and skills
│       ├── bosses.json     # Boss data
│       ├── data.schema.json # Generated from "src/types" by "npm run generate-schema"
│       └── ...
│
├── scripts/                # Lint, guide generation and save analysis scripts
├── public/                 # Files copied to the website build output
├── probeMod/               # BepInEx mod for the game that helps find flags
└── docs/                   # Documentation
```

## Data Flow

### File Upload

1. The user uploads a `.dat` save file via the "Upload save" button or drag-and-drop zone.
2. The file is read using the File API and converted to a `Uint8Array`.
3. The bytes are passed to the decoder, which returns a JavaScript object.

In Chromium browsers (Chrome, Edge, Opera), the file is opened with the File System Access API instead (`save-file-watcher.ts`). The file handle is kept in IndexedDB, so the "Reload" button can read the save again, even after the page is reopened. When the page is reopened and the browser still allows reading the file (e.g. the user chose "Allow on every visit"), the save is loaded automatically. Otherwise, a notice in the topbar asks the user to click on it, since browsers only show the permission popup after a click. While the page is open, the file is checked every 2 seconds (`file-poller.ts`) and reloaded when the game writes it.

### Save Decoding (`save-decoder.ts`)

The Silksong save file is a C# serialized string holding Base64 text of AES-encrypted JSON. Decoding happens in four steps:

| Step | Function              | Description                                                |
| ---- | --------------------- | ---------------------------------------------------------- |
| 1    | `removeHeader(bytes)` | Removes the C# header and the length prefix of the string. |
| 2    | Base64 reconstruction | Rebuilds the Base64 string from byte data.                 |
| 3    | AES decryption        | Decrypts (AES-ECB) using a static key in the same file.    |
| 4    | JSON parsing          | Parses the decrypted text into a JavaScript object.        |

**Decoded output example** (shortened):

```json
{
  "playerData": {
    "hasDash": true,
    "PurchasedBonebottomHeartPiece": false,
    "playTime": 17482.5,
    "completionPercentage": 58,
    "scenesVisited": ["Tut_01", "Crawl_02"],
    "Collectables": {
      "savedData": [{ "Name": "White Flower", "Data": { "Amount": 1 } }]
    }
  },
  "sceneData": {
    "persistentBools": {
      "serializedList": [
        { "SceneName": "Crawl_02", "ID": "Heart Piece", "Value": true }
      ]
    }
  }
}
```

`playerData` holds the fields of the player, and lists of named entries such as the tools and the wishes. `sceneData` holds the state of objects in the rooms, which are found by scene and ID.

### Save Parsing

The object is passed to the parser (`save-parser.ts`), which validates that it has the correct fields using Zod. A decrypted `.json` save can also be uploaded directly, which skips decoding.

## Flag Recognition Logic

### What Are Flags

Flags are internal variables stored in the Silksong save file that record the player's progress and actions. Each flag represents a specific state in the game: a collected item, a defeated boss, or a completed quest.

The [decoded output example](#save-decoding-save-decoderts) shows where they are in a save: `hasDash` is a field of `playerData`, while `Heart Piece` is the ID of an object in the scene `Crawl_02`.

These names come directly from the game. When the player performs an action, the game sets the corresponding flag to `true` or updates its value (integer for upgrades).

### How Flags Are Used by the Tracker

Each item in the data files has a `type` and usually a `flag` field that tell the app which save value to check (and, for scene-based types, a `scene` field).

Example item from `main.json`:

```json
{
  "act": 1,
  "flag": "hasDash",
  "id": "ability-swift-step",
  "label": "Swift Step",
  "type": "flag"
}
```

When a save is loaded, `analyzeSave` (`src/analysis/analyze-save.ts`) works out the status of every item with `evaluateItem` (`evaluate-item.ts`). For each item type, it reads the matching part of the save (a `playerData` field for `flag`, an entry in a `savedData` list for tools, collectables, wishes and relics, a scene flag for `sceneBool`, and so on) and returns a status of `missing`, `inProgress` or `done`.

For a `flag` item, the item is obtained if the flag is `true`.

### DLC Content

Items added by a DLC have a `dlc` field. The "Additional content" dropdown of the top bar has a checkbox for each DLC. The items of an unchecked DLC are hidden and not counted, in both the Progress and the Map tab, and the areas that only exist in that DLC are left out of the area filter.

The save stores the version of the game that wrote it (`playerData.version`). Uploading a save checks the DLCs that this version has and unchecks the others (`dlc-dropdown.ts`). When the same file is only read again, such as when the game saves, the choice of the user is kept, unless the game was updated to a version with other DLCs.

To add a DLC, add it to `src/types/DLC.ts` with its name, its icon in the main menu of the game and the first version of the game that has it, run `npm run generate-schema`, and set the `dlc` field of its items.

### Example Flag Mapping

These are the results for the decoded output example above:

| Item          | Type          | Flag                            | Value in the save file | Result   |
| ------------- | ------------- | ------------------------------- | ---------------------- | -------- |
| Swift Step    | `flag`        | `hasDash`                       | `true`                 | Obtained |
| Mask Shard #1 | `flag`        | `PurchasedBonebottomHeartPiece` | `false`                | Missing  |
| Mask Shard #2 | `sceneBool`   | `Heart Piece` in `Crawl_02`     | `true`                 | Obtained |
| Everbloom     | `collectable` | `White Flower`                  | `Amount` is 1          | Obtained |

### Finding Flags

There are two ways to find the flag of something in the game:

- Save before and after the action, then compare the two saves with `npm run diff -- <before> <after> --flags`.
- Install the `WhatDidIPickUp` mod from `probeMod/` ([BepInEx](https://github.com/BepInEx/BepInEx) is required). It logs save values as the game changes them, and has keys to print every journal entry in the format of `journal.json` and to create a restore point.

The mod is built from `probeMod/WhatDidIPickUp.csproj` with the [.NET SDK](https://dotnet.microsoft.com/download), against the assemblies of the installed game and of BepInEx: `dotnet build probeMod -c Release -p:GameDir="<path to the Hollow Knight Silksong folder>"`. BepInEx is looked for in the `BepInEx` folder of the game, unless `-p:BepInExDir=<path>` is given. Copy `WhatDidIPickUp.dll` from `probeMod/bin/Release/netstandard2.1` to `BepInEx/plugins`.

### Why Flags Have Readable Names

Flags such as `"Collectable Item Pickup"`, `"Heart Piece"`, or `"Beastfly Hunt"` are not arbitrary -
they are the exact string identifiers used by the game's code when saving data.

These names come from:

- Unity's C# variable names serialized in the `.dat` file;
- Community reverse-engineering of Silksong's prototype saves;
- Empirical testing (comparing flags before and after certain in-game actions).

## Reachability

Items that cannot be reached yet with what the save has are marked with a lock icon. The tracker uses the item-randomizer logic of the [Silksong Archipelago Randomizer](https://github.com/Batatvideogames/silksong-archipelago-randomizer) (MIT license), which lists, for every location and every part of every room, which abilities and items reach it.

- `src/data/logic/compiled.json` is generated by `npm run compile-logic -- <path to APWorld/silksong/map_logic.json>` from the randomizer's repository. Every trick and glitch (its "Technique" entries and "Proficient" options) is forced off, so only plain movement counts. Update it by running the script on a newer version of the randomizer.
- `src/data/logic/leaves.json` says how to read each item that the logic checks for from the save: from tracker items, a player data field, the game mode, or a constant. `leaves-evidence.json` says where each of these was confirmed in the code of the game or the randomizer. It is a separate file so that it is not sent to the browser.
- `src/data/logic/locations.json` links tracker items to the randomizer locations that are the same in-game check. Here and in `leaves.json`, a tracker item is written as its type and ID (e.g. `flag:ability-silk-soar`).
- `src/analysis/logic-schema.ts` defines the format of these files.
- `src/analysis/logic-solver.ts` solves the logic for the items that are had. `compile-logic` also uses it, to leave out what cannot be reached even with every item.
- `scripts/fold-logic.ts` folds what is always or never met into constants, and `scripts/logic-compiler.ts` turns the rest into the compact form.
- `src/analysis/reachability.ts` reads those items from the save and applies the result to the tracker items. An item linked to locations is out of reach if none of them can be reached. Any other item with a scene is out of reach if no part of its room can be reached. Items the logic knows nothing about are never marked.
- `src/app/out-of-reach.ts` downloads the logic the first time there is progress to show, so the lock icons can appear shortly after the items.
