/**
 * Archive type tokens (D-14). Values are React Native style objects.
 *
 * React Native can't set font width, so the condensed display face is a separate
 * static font file (Archivo Condensed, 75% width; the mockups used ~70%).
 * `fontFamily` names must match the names the app registers with expo-font.
 */
export const fontFamily = {
  display: 'ArchivoCondensed-ExtraBold',
  ui: 'Archivo-Regular',
  uiMedium: 'Archivo-Medium',
  uiSemiBold: 'Archivo-SemiBold',
  mono: 'DMMono-Regular',
  monoMedium: 'DMMono-Medium',
} as const;

/** Font files the app must bundle, keyed by the family name it registers. All are OFL-licensed. */
export const fontFiles: Record<(typeof fontFamily)[keyof typeof fontFamily], string> = {
  'ArchivoCondensed-ExtraBold': 'Archivo_Condensed-ExtraBold.ttf',
  'Archivo-Regular': 'Archivo-Regular.ttf',
  'Archivo-Medium': 'Archivo-Medium.ttf',
  'Archivo-SemiBold': 'Archivo-SemiBold.ttf',
  'DMMono-Regular': 'DMMono-Regular.ttf',
  'DMMono-Medium': 'DMMono-Medium.ttf',
};

/** The only allowed font sizes. */
export const fontSize = [10, 11, 12, 13, 15, 26, 34, 40] as const;
export type FontSize = (typeof fontSize)[number];

export interface TextStyle {
  fontFamily: string;
  fontSize: FontSize;
  lineHeight: number;
  letterSpacing?: number;
  textTransform?: 'uppercase';
}

export const text = {
  /** Screen titles ("COLLECTION"), sitting on a 2px rule. */
  displayLarge: { fontFamily: fontFamily.display, fontSize: 40, lineHeight: 40, letterSpacing: -0.4, textTransform: 'uppercase' },
  /** Drink name on its detail card. */
  display: { fontFamily: fontFamily.display, fontSize: 34, lineHeight: 33, textTransform: 'uppercase' },
  /** Card titles, section headers, the stamp word. */
  displaySmall: { fontFamily: fontFamily.display, fontSize: 26, lineHeight: 26, textTransform: 'uppercase' },
  /** Brand name on a grid card. */
  brandTag: { fontFamily: fontFamily.display, fontSize: 10, lineHeight: 13, letterSpacing: 0.6, textTransform: 'uppercase' },
  /** Emphasized one-liners ("Added to your collection"). */
  title: { fontFamily: fontFamily.uiSemiBold, fontSize: 15, lineHeight: 20 },
  body: { fontFamily: fontFamily.ui, fontSize: 15, lineHeight: 22 },
  bodySmall: { fontFamily: fontFamily.ui, fontSize: 13, lineHeight: 18 },
  label: { fontFamily: fontFamily.uiSemiBold, fontSize: 12, lineHeight: 16 },
  caption: { fontFamily: fontFamily.ui, fontSize: 11, lineHeight: 16 },
  /** Data values: mg, g, ml, dates. */
  data: { fontFamily: fontFamily.mono, fontSize: 13, lineHeight: 18 },
  dataSmall: { fontFamily: fontFamily.mono, fontSize: 12, lineHeight: 16 },
  /** Catalog numbers ("No.0412"). */
  catalogNumber: { fontFamily: fontFamily.mono, fontSize: 10, lineHeight: 14 },
  /** Small mono labels ("US SET", "NOTES"). */
  monoLabel: { fontFamily: fontFamily.mono, fontSize: 11, lineHeight: 14, letterSpacing: 0.9, textTransform: 'uppercase' },
  /** Text inside the stamp's date block. */
  stampDetail: { fontFamily: fontFamily.monoMedium, fontSize: 11, lineHeight: 15, letterSpacing: 0.66, textTransform: 'uppercase' },
} as const satisfies Record<string, TextStyle>;

export type TextVariant = keyof typeof text;
