export const DLCS = ["sea-of-sorrow"] as const;

export type DLC = (typeof DLCS)[number];

export const DLC_LABELS = {
  "sea-of-sorrow": "Sea of Sorrow",
} as const satisfies Record<DLC, string>;

/** The icon of each DLC in the main menu of the game. */
export const DLC_ICONS = {
  "sea-of-sorrow": "icons/Sea_of_Sorrow.png",
} as const satisfies Record<DLC, string>;

/** The first version of the game that has each DLC. */
export const DLC_MINIMUM_VERSIONS = {
  "sea-of-sorrow": "1.1",
} as const satisfies Record<DLC, string>;
