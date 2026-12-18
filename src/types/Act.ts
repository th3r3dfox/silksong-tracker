export const ACTS = [1, 2, 3] as const;

export type Act = (typeof ACTS)[number];
