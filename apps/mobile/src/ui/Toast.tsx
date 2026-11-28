import { useEffect, useSyncExternalStore } from 'react';
import { AccessibilityInfo, View } from 'react-native';
import Animated, { FadeIn, FadeOut, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { radius, size, space, toast as timing, useTheme } from '../theme';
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
    if (message) AccessibilityInfo.announceForAccessibility(message.text);
  }, [message]);

  if (!message) return null;
  return (
    <View
      pointerEvents="none"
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
        style={{
          backgroundColor: colors.primary,
          borderRadius: radius.control,
          paddingVertical: space.sm,
          paddingHorizontal: space.md,
        }}
      >
        <Text variant="bodySmall" color="onPrimary" numberOfLines={2}>
          {message.text}
        </Text>
      </Animated.View>
    </View>
  );
}
