import { Pressable, View, type PressableProps } from 'react-native';
import type { ReactNode } from 'react';
import { minTapTarget, opacity, radius, size, space, stroke, useTheme } from '../theme';
import { Text } from './Text';

interface ButtonProps extends Omit<PressableProps, 'children' | 'style'> {
  label: string;
  /** `primary`: the one filled action on a screen. `outline`: equal-weight choices. `plain`: text only. */
  kind?: 'primary' | 'outline' | 'plain';
  icon?: ReactNode;
  /** A small secondary control (44pt tall) for use inside a section, like "Rate". */
  compact?: boolean;
}

export function Button({ label, kind = 'primary', icon, compact, disabled, ...rest }: ButtonProps) {
  const { colors } = useTheme();
  const primary = kind === 'primary';
  const framed = kind !== 'plain';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      {...rest}
      style={({ pressed }) => ({
        minHeight: framed && !compact ? size.buttonHeight : minTapTarget,
        borderRadius: radius.control,
        ...(primary ? { backgroundColor: colors.primary } : null),
        ...(kind === 'outline' ? { borderWidth: stroke.hairline, borderColor: colors.text } : null),
        paddingHorizontal: compact ? space.md : space.lg,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: space.xs,
        opacity: disabled ? opacity.disabled : pressed ? opacity.pressed : 1,
      })}
    >
      {icon ? <View>{icon}</View> : null}
      <Text variant={compact ? 'label' : framed ? 'title' : 'body'} color={primary ? 'onPrimary' : 'text'} uppercase={primary}>
        {label}
      </Text>
    </Pressable>
  );
}
