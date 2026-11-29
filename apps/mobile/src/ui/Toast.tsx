import { useEffect, useSyncExternalStore } from 'react';
import { AccessibilityInfo, Pressable, View } from 'react-native';
import Animated, { FadeIn, FadeOut, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { minTapTarget, opacity, radius, size, space, toast as timing, useTheme } from '../theme';
import { toasts } from './toastStore';
import { Text } from './Text';

/**
 * The quiet confirmation after an Add (D-36): about two seconds, above the drink page's Add button,
 * never blocking a tap. Screen readers hear it; with reduced motion it appears without fading.
 */
export function ToastHost() {
  const message = useSyncExternalStore(toasts.subscribe, toasts.getSnapshot);
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    if (message) AccessibilityInfo.announceForAccessibility(message.action ? `${message.text}. ${message.action.hint}.` : message.text);
  }, [message]);

  if (!message) return null;
  return (
    <View
      // Taps pass through to the page, except on the action.
      pointerEvents="box-none"
      style={{
        position: 'absolute',
        left: space.gutter,
        right: space.gutter,
        // Above the Add bar, so the button stays visible and tappable.
        bottom: insets.bottom + size.buttonHeight + space.lg + space.sm,
        // Spans the gutters like the Add button below it.
        alignItems: 'stretch',
      }}
    >
      <Animated.View
        key={message.id}
        {...(reduceMotion ? null : { entering: FadeIn.duration(timing.fadeMs), exiting: FadeOut.duration(timing.fadeMs) })}
        pointerEvents="box-none"
        style={{
          backgroundColor: colors.primary,
          borderRadius: radius.control,
          paddingVertical: message.action ? 0 : space.sm,
          paddingLeft: space.md,
          paddingRight: message.action ? space.xs : space.md,
          flexDirection: 'row',
          alignItems: 'center',
          gap: space.sm,
        }}
      >
        <Text variant="bodySmall" color="onPrimary" numberOfLines={2} style={{ flex: 1, paddingVertical: message.action ? space.sm : 0 }} pointerEvents="none">
          {message.text}
        </Text>
        {message.action ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={message.action.hint}
            onPress={() => {
              const act = message.action!;
              toasts.hide();
              act.onPress();
            }}
            style={({ pressed }) => ({
              minHeight: minTapTarget,
              minWidth: minTapTarget,
              paddingHorizontal: space.sm,
              alignItems: 'center',
              justifyContent: 'center',
              opacity: pressed ? opacity.pressed : 1,
            })}
          >
            <Text variant="label" color="onPrimary">
              {message.action.label}
            </Text>
          </Pressable>
        ) : null}
      </Animated.View>
    </View>
  );
}
