import { useEffect, type RefObject } from 'react';
import { AccessibilityInfo } from 'react-native';
import { useNavigation } from 'expo-router';

/**
 * Tapping the tab you're on scrolls its list back to the top, as on iOS. The bar has no words, so this
 * is the main way back up a long list. Like expo-router's `useScrollToTop`, but it jumps without
 * animating when reduced motion is on (principle 6).
 */
export function useTabPressScrollToTop(ref: RefObject<{ scrollToOffset: (p: { offset: number; animated?: boolean }) => void } | null>) {
  const navigation = useNavigation();
  useEffect(
    () =>
      navigation.addListener('tabPress' as never, ((e: { defaultPrevented?: boolean }) => {
        if (!navigation.isFocused() || e.defaultPrevented) return;
        void AccessibilityInfo.isReduceMotionEnabled()
          .catch(() => false)
          .then((reduced) => ref.current?.scrollToOffset({ offset: 0, animated: !reduced }));
      }) as never),
    [navigation, ref],
  );
}
