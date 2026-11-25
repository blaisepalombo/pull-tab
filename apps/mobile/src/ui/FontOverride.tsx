import { createContext, useContext } from 'react';

/** Token family name → family to draw instead. Empty in the app; the type specimens screen fills it. */
export type FontOverride = Readonly<Record<string, string>>;

const FontOverrideContext = createContext<FontOverride>({});

export const FontOverrideProvider = FontOverrideContext.Provider;

export function useFontOverride(): FontOverride {
  return useContext(FontOverrideContext);
}
