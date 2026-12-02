import Constants from 'expo-constants';

/**
 * Public URLs for the privacy policy and terms (docs/legal/). Empty until the owner hosts them
 * (docs/legal/README.md, step 4); the About & credits screen says they aren't published yet.
 */
export const LEGAL_LINKS = {
  privacyPolicy: '',
  terms: '',
};

/** Open Food Facts attribution (D-07): ODbL for the data, CC BY-SA for any of its images. */
export const OPEN_FOOD_FACTS_LINKS = {
  site: 'https://world.openfoodfacts.org',
  odbl: 'https://opendatacommons.org/licenses/odbl/1-0/',
  ccBySa: 'https://creativecommons.org/licenses/by-sa/3.0/',
};

/** Phosphor Icons, the app's one icon family (D-40), under the MIT License. The notice ships in src/ui/icons. */
export const PHOSPHOR_LINKS = {
  site: 'https://phosphoricons.com',
  /** The exact version the paths are copied from (the repo has no release tag for it), with its MIT license. */
  license: 'https://www.npmjs.com/package/@phosphor-icons/core/v/2.1.1',
};

/** The version from app.json, e.g. "0.1.0". */
export function appVersion(): string {
  return Constants.expoConfig?.version ?? 'Unknown';
}
