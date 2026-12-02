import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { size, space } from '../theme';

/**
 * Where the floating tab bar sits (D-40), worked out from the safe-area inset alone, so screens
 * know their clearance on the first frame. `bottom` is the gap under the bar: the home indicator's
 * inset, or `space.md` on phones without one. `clearance` is how much bottom padding a tab screen's
 * scrolling content needs for its last item to rest `space.md` above the bar.
 */
export function tabBarMetrics(bottomInset: number) {
  const bottom = Math.max(bottomInset, space.md);
  return { bottom, height: size.tabBar, clearance: bottom + size.tabBar + space.md };
}

/** Bottom padding for content on a tab screen. Pushed and modal screens have no tab bar and don't use it. */
export function useTabBarClearance(): number {
  return tabBarMetrics(useSafeAreaInsets().bottom).clearance;
}

