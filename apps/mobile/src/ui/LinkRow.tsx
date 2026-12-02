import { Pressable, View } from 'react-native';
import { minTapTarget, opacity, space, stroke, useTheme } from '../theme';
import { ChevronIcon } from './Icons';
import { Text } from './Text';

interface Props {
  label: string;
  onPress: () => void;
  /** `link` opens a web page (and says so to screen readers); `button` opens a screen in the app. */
  role?: 'link' | 'button';
}

/** A tappable row with a hairline below and a chevron at the right. */
export function LinkRow({ label, onPress, role = 'button' }: Props) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole={role}
      accessibilityLabel={label}
      accessibilityHint={role === 'link' ? 'Opens in your browser' : undefined}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: minTapTarget,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        borderBottomWidth: stroke.hairline,
        borderBottomColor: colors.line,
        opacity: pressed ? opacity.pressed : 1,
      })}
    >
      <Text variant="body">{label}</Text>
      {/* The caret's glyph has built-in side space; pull it out so its ink ends at the hairline's edge. */}
      <View style={{ marginRight: -space.xxs }}>
        <ChevronIcon small color="textMuted" />
      </View>
    </Pressable>
  );
}
