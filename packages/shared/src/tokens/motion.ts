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
  /** How long the quiet "Logged again" line stays before the scanner is ready for the next can. */
  noticeMs: 4000,
} as const;

/** The "added to your collection" sequence. */
export const logMoment = {
  card: { delayMs: 100, durationMs: 600, fromTranslateY: 24, easing: [0.2, 0.8, 0.2, 1] as Bezier },
  stamp: {
    delayMs: 700,
    durationMs: 520,
    fromScale: 1.9,
    /** The scale dips to this just before settling at 1, for a slight press. */
    settleScale: 0.96,
    rotationDeg: -8,
    easing: [0.3, 0.7, 0.3, 1] as Bezier,
    /** Fired when the stamp touches down (expo-haptics ImpactFeedbackStyle). */
    haptic: 'heavy',
  },
} as const;
