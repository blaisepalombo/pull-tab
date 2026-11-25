import { fontFamily } from '@app/shared/tokens';
import type { FontOverride } from '../ui/FontOverride';

/**
 * Temporary: UI + mono pairings the owner is choosing between on the phone. All OFL,
 * all on Google Fonts, none of them Inter or Roboto. Display stays Archivo Condensed.
 * Delete this file, the specimens screen and `assets/fonts/candidates` once one is
 * picked and moved into the tokens.
 */
export interface TypeCandidate {
  key: string;
  name: string;
  why: string;
  override: FontOverride;
}

/** Shows the fonts the app uses today, for comparison. */
const current: TypeCandidate = {
  key: 'current',
  name: 'Archivo + DM Mono (current)',
  why: 'What the app uses now.',
  override: {},
};

function pairing(key: string, name: string, why: string, ui: string, mono: string): TypeCandidate {
  return {
    key,
    name,
    why,
    override: {
      [fontFamily.ui]: `${ui}-Regular`,
      [fontFamily.uiMedium]: `${ui}-Medium`,
      [fontFamily.uiSemiBold]: `${ui}-SemiBold`,
      [fontFamily.mono]: `${mono}-Regular`,
      [fontFamily.monoMedium]: `${mono}-Medium`,
    },
  };
}

export const typeCandidates: TypeCandidate[] = [
  current,
  pairing('plex', 'IBM Plex Sans + IBM Plex Mono', 'Engineered, squared-off curves; one family for UI and data.', 'IBMPlexSans', 'IBMPlexMono'),
  pairing('geist', 'Geist + Geist Mono', 'Tight, geometric and very plain; the most minimal of the three.', 'Geist', 'GeistMono'),
  pairing('instrument', 'Instrument Sans + JetBrains Mono', 'Crisp grotesk with sharp terminals; a taller, very legible mono.', 'InstrumentSans', 'JetBrainsMono'),
];

/** expo-font map for the candidates, loaded only by the specimens screen. */
export const candidateFontAssets: Record<string, number> = {
  'IBMPlexSans-Regular': require('../../assets/fonts/candidates/IBMPlexSans-Regular.ttf'),
  'IBMPlexSans-Medium': require('../../assets/fonts/candidates/IBMPlexSans-Medium.ttf'),
  'IBMPlexSans-SemiBold': require('../../assets/fonts/candidates/IBMPlexSans-SemiBold.ttf'),
  'IBMPlexMono-Regular': require('../../assets/fonts/candidates/IBMPlexMono-Regular.ttf'),
  'IBMPlexMono-Medium': require('../../assets/fonts/candidates/IBMPlexMono-Medium.ttf'),
  'Geist-Regular': require('../../assets/fonts/candidates/Geist-Regular.ttf'),
  'Geist-Medium': require('../../assets/fonts/candidates/Geist-Medium.ttf'),
  'Geist-SemiBold': require('../../assets/fonts/candidates/Geist-SemiBold.ttf'),
  'GeistMono-Regular': require('../../assets/fonts/candidates/GeistMono-Regular.ttf'),
  'GeistMono-Medium': require('../../assets/fonts/candidates/GeistMono-Medium.ttf'),
  'InstrumentSans-Regular': require('../../assets/fonts/candidates/InstrumentSans-Regular.ttf'),
  'InstrumentSans-Medium': require('../../assets/fonts/candidates/InstrumentSans-Medium.ttf'),
  'InstrumentSans-SemiBold': require('../../assets/fonts/candidates/InstrumentSans-SemiBold.ttf'),
  'JetBrainsMono-Regular': require('../../assets/fonts/candidates/JetBrainsMono-Regular.ttf'),
  'JetBrainsMono-Medium': require('../../assets/fonts/candidates/JetBrainsMono-Medium.ttf'),
};
