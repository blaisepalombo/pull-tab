import type { ReactNode } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { space, useTheme } from '../theme';

/** Full-screen surface on the theme background, padded below the status bar. */
export function Screen({ children, gutter = true }: { children: ReactNode; gutter?: boolean }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View
      style={{
        flex: 1,
        backgroundColor: colors.background,
        paddingTop: insets.top + space.md,
        paddingHorizontal: gutter ? space.gutter : 0,
      }}
    >
      {children}
    </View>
  );
}
