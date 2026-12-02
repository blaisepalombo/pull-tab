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
 * The confirmation panel after "Drinking this" (D-41, replacing D-36's toast). It sits in the
 * drink page's bottom bar with Undo, fades in (no fade with reduced motion) and gives the button
 * back after `visibleMs`, counted once any size question is answered or skipped. It leaves without
 * a fade: the button takes its place in the same spot, and two views fading there would overlap.
 */
export const logConfirmation = {
  visibleMs: 2000,
  /** With a screen reader on: long enough to reach Undo (WCAG 2.2.1 timing adjustable). */
  screenReaderVisibleMs: 8000,
  fadeMs: duration.quick,
} as const;
