import { useEffect } from 'react';
import { Platform } from 'react-native';
import * as Haptics from 'expo-haptics';
import {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { logMoment } from '../theme';

/** The share of the stamp's duration spent falling; the rest is the settle (from the mockup keyframes). */
const STAMP_FALL = 0.6;

function landHaptic(): void {
  if (Platform.OS === 'web') return;
  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
}

/**
 * Drives the "added to your collection" sequence from the `logMoment` tokens:
 * the card files in, a pause, then the stamp lands with a heavy haptic.
 * With reduced motion on, everything starts in place and only the haptic fires.
 */
export function useLogMoment() {
  const reduceMotion = useReducedMotion();
  const { card, stamp } = logMoment;

  const cardProgress = useSharedValue(reduceMotion ? 1 : 0);
  const stampOpacity = useSharedValue(reduceMotion ? 1 : 0);
  const stampScale = useSharedValue(reduceMotion ? 1 : stamp.fromScale);

  useEffect(() => {
    if (reduceMotion) {
      landHaptic();
      return;
    }
    const cardEasing = Easing.bezier(...card.easing);
    const stampEasing = Easing.bezier(...stamp.easing);
    const fall = stamp.durationMs * STAMP_FALL;
    const settle = stamp.durationMs - fall;

    cardProgress.value = withDelay(card.delayMs, withTiming(1, { duration: card.durationMs, easing: cardEasing }));
    stampOpacity.value = withDelay(stamp.delayMs, withTiming(1, { duration: fall, easing: stampEasing }));
    stampScale.value = withDelay(
      stamp.delayMs,
      withSequence(
        withTiming(stamp.settleScale, { duration: fall, easing: stampEasing }, (finished) => {
          if (finished) scheduleOnRN(landHaptic);
        }),
        withTiming(1, { duration: settle, easing: stampEasing }),
      ),
    );
  }, [reduceMotion, card, stamp, cardProgress, stampOpacity, stampScale]);

  const cardStyle = useAnimatedStyle(() => ({
    opacity: cardProgress.value,
    transform: [{ translateY: (1 - cardProgress.value) * card.fromTranslateY }],
  }));

  const stampStyle = useAnimatedStyle(() => ({
    opacity: stampOpacity.value,
    transform: [{ scale: stampScale.value }],
  }));

  return { cardStyle, stampStyle };
}
