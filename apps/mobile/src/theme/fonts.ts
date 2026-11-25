import { fontFiles } from '@app/shared/tokens';

type FamilyName = keyof typeof fontFiles;

/** expo-font map: family name (as the tokens use it) → bundled file. Files come from `fontFiles`. */
export const fontAssets: Record<FamilyName, number> = {
  'ArchivoCondensed-ExtraBold': require('../../assets/fonts/Archivo_Condensed-ExtraBold.ttf'),
  'Archivo-Regular': require('../../assets/fonts/Archivo-Regular.ttf'),
  'Archivo-Medium': require('../../assets/fonts/Archivo-Medium.ttf'),
  'Archivo-SemiBold': require('../../assets/fonts/Archivo-SemiBold.ttf'),
  'DMMono-Regular': require('../../assets/fonts/DMMono-Regular.ttf'),
  'DMMono-Medium': require('../../assets/fonts/DMMono-Medium.ttf'),
};
