import { createContext, useContext, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';
import { themes, type ColorTokens, type ThemeName } from '@app/shared/tokens';

export interface Theme {
  name: ThemeName;
  colors: ColorTokens;
}

const paperTheme: Theme = { name: 'paper', colors: themes.paper };
const inkTheme: Theme = { name: 'ink', colors: themes.ink };

const ThemeContext = createContext<Theme>(paperTheme);

/** Paper is primary (D-14); the ink theme follows the system dark setting. */
export function ThemeProvider({ children, override }: { children: ReactNode; override?: ThemeName }) {
  const scheme = useColorScheme();
  const name: ThemeName = override ?? (scheme === 'dark' ? 'ink' : 'paper');
  return <ThemeContext.Provider value={name === 'ink' ? inkTheme : paperTheme}>{children}</ThemeContext.Provider>;
}

export function useTheme(): Theme {
  return useContext(ThemeContext);
}
