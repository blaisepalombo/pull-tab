/**
 * Archive motion tokens (D-14, principle 6). Ordinary UI is quick and quiet.
 * The only big moment is logging a drink: the card files in, a pause, then the stamp lands.
 */

/** Cubic-bezier control points, usable with Reanimated's Easing.bezier(...). */
export type Bezier = readonly [number, number, number, number];

export const duration = {
  /** Presses, toggles, small state changes. */
  quick: 150,
  /** Screen transitions. Principle 6: under 200ms. */
  standard: 180,
} as const;

export const easing = {
  standard: [0.2, 0.8, 0.2, 1],
  exit: [0.4, 0, 1, 1],
} as const satisfies Record<string, Bezier>;

/** Scan tab timing (#11). */
export const scanTiming = {
  /** With no barcode read after this long, show the "dark store or blurry" hint. */
  hintAfterMs: 8000,
  /** How long a scan message stays before the scanner is ready for the next can. */
  noticeMs: 4000,
} as const;

/** Search's typed-barcode lookup (D-42). */
export const searchTiming = {
  /** A complete, valid code looks itself up after the typing pauses this long, never per keystroke. */
  typedLookupPauseMs: 600,
} as const;

/**
 * The quiet toast that confirms an Add on the drink page (D-36), replacing the full-screen
 * "added" moment. It fades in and out (no movement with reduced motion) and never blocks.
 */
export const toast = {
  visibleMs: 2000,
  fadeMs: duration.quick,
} as const;
