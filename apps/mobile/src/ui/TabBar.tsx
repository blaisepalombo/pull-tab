import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { maxFontScale } from '@app/shared/tokens';
import { minTapTarget, opacity, radius, size, space, stroke, useTheme } from '../theme';
import { ScanIcon } from './Icons';
import { Text } from './Text';

/**
 * Bottom bar from the mockup: text tabs on an ink hairline, with Scan as the one
 * filled button in the middle (principle 10: the main action sits under the thumb).
 */
export function TabBar({ state, descriptors, emitter, navigateToTab }: BottomTabBarProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  const go = (routeKey: string, focused: boolean) => {
    const event = emitter.emit({ type: 'tabPress', target: routeKey, canPreventDefault: true });
    if (!focused && !event.defaultPrevented) navigateToTab(routeKey);
  };

  return (
    <View
      accessibilityRole="tablist"
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        minHeight: size.tabBar + insets.bottom,
        paddingBottom: insets.bottom,
        paddingHorizontal: space.gutter,
        backgroundColor: colors.background,
        borderTopWidth: stroke.hairline,
        borderTopColor: colors.text,
      }}
    >
      {state.routes.map((route, index) => {
        const focused = state.index === index;
        const label = descriptors[route.key]?.options.title ?? route.name;
        if (route.name === 'scan') {
          return (
            <View key={route.key} style={{ flex: 1.4, alignItems: 'center' }}>
              <Pressable
                accessibilityRole="tab"
                accessibilityState={{ selected: focused }}
                accessibilityLabel="Scan"
                onPress={() => go(route.key, focused)}
                style={({ pressed }) => ({
                  height: size.scanButtonHeight,
                  paddingHorizontal: space.lg,
                  borderRadius: radius.control,
                  backgroundColor: colors.primary,
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: space.xs,
                  opacity: pressed ? opacity.pressed : 1,
                })}
              >
                <ScanIcon color="onPrimary" />
                <Text variant="label" color="onPrimary" uppercase maxFontSizeMultiplier={maxFontScale.label} numberOfLines={1}>
                  {label}
                </Text>
              </Pressable>
            </View>
          );
        }
        return (
          <Pressable
            key={route.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: focused }}
            onPress={() => go(route.key, focused)}
            style={({ pressed }) => ({
              flex: 1,
              minHeight: minTapTarget,
              justifyContent: 'center',
              alignItems: 'center',
              opacity: pressed ? opacity.pressed : 1,
            })}
          >
            <Text variant="label" color={focused ? 'text' : 'textMuted'} maxFontSizeMultiplier={maxFontScale.label} numberOfLines={1}>
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
