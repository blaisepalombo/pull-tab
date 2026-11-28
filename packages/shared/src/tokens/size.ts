/**
 * Fixed component sizes from the Archive mockup (D-14), in points.
 * The illustrated can (D-10) is drawn in a 64×128 viewBox and scaled to these sizes.
 */
export const size = {
  /** Can drawn on a grid card. */
  canGrid: { width: 38, height: 76 },
  /** Can drawn on the drink page. */
  canDetail: { width: 88, height: 176 },
  /** Backdrop ("well") behind the can on the drink page. */
  canDetailWell: { width: 112, height: 200 },
  /** Can drawn in the "added to your collection" moment. */
  canHero: { width: 118, height: 236 },
  /** Well behind the can in the "added to your collection" moment. */
  canHeroWellHeight: 280,
  /** Height of a specimen card in the collection grid, with room for a two-line flavor. */
  gridCardHeight: 172,
  /** Grid columns in the collection. */
  gridColumns: 3,
  /** Grid columns once system text is larger than `largeTextScale`. */
  gridColumnsLargeText: 2,
  /** One rating square (filled squares are this size; empty ones draw a hairline inside it). */
  ratingMark: 14,
  /** Rating squares in the rating sheet, where they're the input: larger, in the same 44pt targets. */
  ratingMarkInput: 24,
  /** One square per drink in a brand's set: smaller than rating squares, so the two never read alike. */
  setMark: 8,
  /** Rating squares on the drink page are tappable, so each sits in a tap target this wide. */
  ratingTapTarget: 44,
  /** Bar at the bottom of the main tabs, above the safe-area inset. */
  tabBar: 64,
  /** Primary buttons ("Rate it", sign-in). */
  buttonHeight: 52,
  /** The Scan button in the tab bar. */
  scanButtonHeight: 48,
  /** Label column of a ruled data table. */
  tableLabelWidth: 100,
  /** Line icons: one family, drawn with this stroke. */
  icon: 20,
  iconSmall: 18,
  iconStroke: 1.8,
  /** Avatars in the feed. */
  avatar: 32,
  /** Lines of notes shown before the field scrolls. */
  notesMinHeight: 88,
  /** The camera window on the Scan tab: tall enough to frame a can's barcode, short enough to leave the hint and search in view. */
  viewfinderHeight: 260,
} as const;

/** Colors of the illustrated can itself (not the interface): the same in both themes. */
export const can = {
  /** Lid and rim metal. */
  metal: '#BFC6C2',
  /** Vertical highlight down the left of the can. */
  highlight: '#FFFFFF',
  highlightOpacity: 0.16,
} as const;

export const opacity = {
  /** Pressed state for text buttons and cards. */
  pressed: 0.6,
  /** Disabled controls. */
  disabled: 0.4,
} as const;
