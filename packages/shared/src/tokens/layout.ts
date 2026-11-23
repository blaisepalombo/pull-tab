/** Archive spacing, radius and stroke tokens (D-14). Everything sits on a 4/8 grid. */

export const space = {
  xxs: 4,
  xs: 8,
  sm: 12,
  md: 16,
  /** Screen side gutter. */
  gutter: 20,
  lg: 24,
  xl: 32,
  xxl: 48,
  xxxl: 64,
} as const;

export const radius = {
  /** Specimen cards. */
  card: 2,
  /** Buttons, inputs, the stamp. */
  control: 4,
  /** Avatars only. */
  full: 9999,
} as const;

export const stroke = {
  hairline: 1,
  /** Rule under screen titles and around ruled tables. */
  rule: 2,
  /** Stamp border on the drink page. */
  stamp: 2,
  /** Stamp border in the "added to your collection" moment. */
  stampLarge: 3,
  /** Dash pattern for cans not yet found. */
  dash: [3, 3] as const,
} as const;

/** Minimum tap target, in points (principle 10). */
export const minTapTarget = 44;
