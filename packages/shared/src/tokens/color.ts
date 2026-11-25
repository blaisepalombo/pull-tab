/**
 * Archive color tokens (D-14). The paper theme is primary; the dark "ink" theme is neutral black (D-27).
 * (`paper` and `ink` name themes. The text color itself is the `text` token in both.)
 * Components use these semantic names only, never raw hex values.
 * The stamp is the one accent: it marks a logged drink and nothing else (principle 1).
 */
export interface ColorTokens {
  /** Screen background. */
  background: string;
  /** Specimen card surface. */
  card: string;
  /** Backdrop behind a can inside a card. */
  well: string;
  /** Primary text, heading rules, primary button fill. */
  text: string;
  /** Labels and secondary text. */
  textMuted: string;
  /** Hairlines and card borders. */
  line: string;
  /** Dashed outlines of cans not yet found. At least 3:1 on background and card (WCAG 1.4.11). */
  lineStrong: string;
  /** The single accent: the LOGGED stamp. */
  stamp: string;
  /** Primary button fill. */
  primary: string;
  /** Text and icons on the primary button. */
  onPrimary: string;
}

export const paper: ColorTokens = {
  background: '#ECEEEA',
  card: '#F6F7F4',
  well: '#E3E8E2',
  text: '#16201C',
  textMuted: '#5E6863',
  line: '#C3C9C4',
  lineStrong: '#7D8680',
  stamp: '#1F4FD8',
  primary: '#16201C',
  onPrimary: '#ECEEEA',
};

/** Dark theme: true black with neutral greys (D-27). The paper theme's green tint stays in light mode only. */
export const ink: ColorTokens = {
  background: '#000000',
  card: '#111111',
  well: '#1A1A1A',
  text: '#EDEDED',
  textMuted: '#9A9A9A',
  line: '#2A2A2A',
  lineStrong: '#6B6B6B',
  stamp: '#8AA4FF',
  primary: '#EDEDED',
  onPrimary: '#000000',
};

export const themes = { paper, ink } as const;
export type ThemeName = keyof typeof themes;
