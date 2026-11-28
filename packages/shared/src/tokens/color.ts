/**
 * Archive color tokens (D-14). The paper theme is primary; the dark "ink" theme is neutral black (D-27).
 * (`paper` and `ink` name themes. The text color itself is the `text` token in both.)
 * Components use these semantic names only, never raw hex values.
 * The Logged mark is the one accent: a quiet green that marks a logged drink and nothing else
 * (principle 1, updated 2026-11-27 by the owner: straight and subtle, not a tilted cobalt stamp).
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
  /** The Logged mark's border and text: the single accent. At least 4.5:1 on its wash, card and well. */
  logged: string;
  /** The Logged mark's fill: a very pale green, barely off the card. */
  loggedWash: string;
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
  logged: '#386F51',
  loggedWash: '#EAF1EC',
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
  logged: '#74AD87',
  loggedWash: '#132219',
  primary: '#EDEDED',
  onPrimary: '#000000',
};

export const themes = { paper, ink } as const;
export type ThemeName = keyof typeof themes;
