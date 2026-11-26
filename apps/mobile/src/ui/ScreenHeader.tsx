import type { ReactNode } from 'react';
import { View } from 'react-native';
import { space, stroke, useTheme } from '../theme';
import { Text } from './Text';
import { MIN_DISPLAY_SCALE } from './wholeWords';

/** Screen title: condensed uppercase heading on a 2px ink rule, with an optional mono label at right. */
export function ScreenHeader({ title, aside, small, right }: { title: string; aside?: string; small?: boolean; right?: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View
      style={{
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-end',
        borderBottomWidth: stroke.rule,
        borderBottomColor: colors.text,
        paddingBottom: space.xs,
        gap: space.sm,
      }}
    >
      <Text
        variant={small ? 'displaySmall' : 'displayLarge'}
        accessibilityRole="header"
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={MIN_DISPLAY_SCALE}
        style={{ flexShrink: 1 }}
      >
        {title}
      </Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
        {aside ? <Text variant="monoLabel">{aside}</Text> : null}
        {right}
      </View>
    </View>
  );
}
