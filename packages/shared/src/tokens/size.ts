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
  /** Can drawn large, in a feed photo placeholder. */
  canHero: { width: 118, height: 236 },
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
  /** Rating squares on the drink page are tappable, so each sits in a tap target this wide. */
  ratingTapTarget: 44,
  /** Outer height of the floating tab bar (D-40): the Scan button plus `space.xs` above and below, measured from the outer edge (border included). */
  tabBar: 64,
  /** Primary buttons ("Rate it", sign-in). */
  buttonHeight: 52,
  /** The Scan button in the tab bar. */
  scanButtonHeight: 48,
  /** The Scan button has no word (D-40), so it gets a fixed width: 1.5× its height, a clear filled shape. */
  scanButtonWidth: 72,
  /** Label column of a ruled data table. */
  tableLabelWidth: 100,
  /** Phosphor regular icons (D-40). Their line is part of the glyph: 1/16 of the size (1.25pt at 20). */
  icon: 20,
  iconSmall: 18,
  /**
   * Feed and Collection tab icons, by glyph: larger than `icon` so the side tabs hold their own beside the
   * filled Scan button. Newspaper is wide and squares-four is square, so they differ to cover the same area (D-40).
   */
  tabIcon: { newspaper: 26, squaresFour: 28 },
  /** The active tab's rule: a fixed width, centred under the icon, so it matches both glyphs. */
  tabUnderline: 24,
  /** Avatars in the feed. */
  avatar: 32,
  /** Lines of notes shown before the field scrolls. */
  notesMinHeight: 88,
  /** The camera window on the Scan tab: tall enough to frame a can's barcode, short enough to leave the hint and search in view. */
  viewfinderHeight: 260,
  /**
   * The public web demo on a computer (the app is phone-only): the app runs in a phone-sized frame
   * beside a QR code. `phone` is an iPhone 15's screen in points. Windows narrower than `minWindowWidth`
   * (and touch screens) get the app itself, since they're already phone-shaped. `minWindowWidth` fits the
   * framed phone, the gap, the side column and the page padding (tested in `frameApp.test.ts`).
   */
  webPreview: { phone: { width: 390, height: 844 }, qr: 152, sideWidth: 320, minWindowWidth: 840 },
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
