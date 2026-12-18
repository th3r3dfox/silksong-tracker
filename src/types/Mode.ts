export const MODES = ["normal", "steel"] as const;

export type Mode = (typeof MODES)[number];
