import type { ComponentType } from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { minTapTarget, opacity, radius, size, space, stroke, useTheme } from '../theme';
import { NewspaperIcon, ScanIcon, SquaresFourIcon } from './Icons';
import { tabBarMetrics } from './tabBarLayout';

type TabIcon = ComponentType<{ color?: 'text' | 'textMuted'; tab?: boolean }>;

/** Icons for the side tabs, by route name (D-29 order: Feed, Scan, Collection). A new tab must add its icon here. */
const SIDE_ICONS: Partial<Record<string, TabIcon>> = { index: NewspaperIcon, collection: SquaresFourIcon };

/**
 * The floating tab bar (D-40): a rectangle inset from the screen edges, a hairline ink border on
 * the card color, icons only. Scan is the one filled button in the middle (principle 10). It's
 * positioned absolutely so tab screens scroll behind it; they pad their content with
 * `useTabBarClearance`.
 */
export function TabBar({ state, descriptors, emitter, navigateToTab }: BottomTabBarProps) {
  const { colors } = useTheme();
  const { bottom } = tabBarMetrics(useSafeAreaInsets().bottom);

  const go = (routeKey: string, focused: boolean) => {
    const event = emitter.emit({ type: 'tabPress', target: routeKey, canPreventDefault: true });
    if (!focused && !event.defaultPrevented) navigateToTab(routeKey);
  };

  return (
    <View
      accessibilityRole="tablist"
      testID="tab-bar"
      style={{
        position: 'absolute',
        left: space.gutter,
        right: space.gutter,
        bottom,
        height: size.tabBar,
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: space.xs,
        backgroundColor: colors.card,
        borderWidth: stroke.hairline,
        borderColor: colors.text,
        borderRadius: radius.control,
      }}
    >
      {state.routes.map((route, index) => {
        const focused = state.index === index;
        const label = descriptors[route.key]?.options.title ?? route.name;
        if (route.name === 'scan') {
          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: focused }}
              aria-selected={focused}
              accessibilityLabel={label}
              onPress={() => go(route.key, focused)}
              // The button is shorter than the bar; the strip above and below it still counts as Scan.
              hitSlop={{ top: space.xs, bottom: space.xs }}
              style={({ pressed }) => ({
                width: size.scanButtonWidth,
                height: size.scanButtonHeight,
                borderRadius: radius.control,
                backgroundColor: colors.primary,
                justifyContent: 'center',
                alignItems: 'center',
                opacity: pressed ? opacity.pressed : 1,
              })}
            >
              <ScanIcon color="onPrimary" />
            </Pressable>
          );
        }
        const Glyph = SIDE_ICONS[route.name];
        if (!Glyph) throw new Error(`TabBar has no icon for the "${route.name}" tab`);
        return (
          <Pressable
            key={route.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: focused }}
            // react-native-web doesn't map accessibilityState to aria-selected.
            aria-selected={focused}
            accessibilityLabel={label}
            onPress={() => go(route.key, focused)}
            style={({ pressed }) => ({
              flex: 1,
              alignSelf: 'stretch',
              minHeight: minTapTarget,
              justifyContent: 'center',
              alignItems: 'center',
              opacity: pressed ? opacity.pressed : 1,
            })}
          >
            {/* The rule sits at the foot of the icon box (the glyphs' own space puts it about 4pt under the ink), out of
                the layout, so the icon stays level with Scan's and nothing moves between states. */}
            <View>
              <Glyph tab color={focused ? 'text' : 'textMuted'} />
              <View style={{ position: 'absolute', top: '100%', left: 0, right: 0, alignItems: 'center' }}>
                <View
                  testID={`tab-underline-${route.name}`}
                  style={{ width: size.tabUnderline, height: stroke.rule, backgroundColor: focused ? colors.text : 'transparent' }}
                />
              </View>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}
