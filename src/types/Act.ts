export const ACTS = [1, 2, 3] as const;

export type Act = (typeof ACTS)[number];

export const ACT_ROMAN_NUMERALS = {
  1: "I",
  2: "II",
  3: "III",
} as const satisfies Record<Act, string>;
