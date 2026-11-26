import { useRef, type ComponentRef } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { minTapTarget, opacity, radius, space, useTheme } from '../theme';
import { Text } from '../ui/Text';
import type { CollectionFilter, StatusFilter } from './filters';

const STATUSES: { value: StatusFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'logged', label: 'Logged' },
  { value: 'missing', label: 'Missing' },
  { value: 'rare', label: 'Rare' },
];

interface Props {
  filter: CollectionFilter;
  brandName: string | null;
  onStatus: (s: StatusFilter) => void;
  onBrands: () => void;
}

/**
 * All / Logged / Missing / Rare, plus Brands at the right. The active option is filled ink.
 * At normal text sizes it fits the width; at large text it scrolls sideways instead of
 * running off the screen.
 */
export function FilterBar({ filter, brandName, onStatus, onBrands }: Props) {
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  return (
    // Runs to the screen edges, so when it scrolls the options slide off the edge, not the gutter.
    <ScrollView
      ref={scroller}
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityRole="tablist"
      style={{ marginHorizontal: -space.gutter }}
      // A chosen brand sits at the end; keep it in view when the bar overflows.
      onContentSizeChange={() => {
        if (brandName) scroller.current?.scrollToEnd({ animated: false });
      }}
      contentContainerStyle={{ flexGrow: 1, flexDirection: 'row', alignItems: 'center', gap: space.xs, paddingBottom: space.xxs, paddingHorizontal: space.gutter }}
    >
      {STATUSES.map((s) => (
        <FilterOption
          key={s.value}
          label={s.label}
          active={filter.status === s.value}
          onPress={() => onStatus(s.value)}
        />
      ))}
      <View style={{ flex: 1 }} />
      <FilterOption
        label={brandName ?? 'Brands'}
        active={brandName !== null}
        onPress={onBrands}
        hint="Choose a brand"
      />
    </ScrollView>
  );
}

function FilterOption({ label, active, onPress, hint }: { label: string; active: boolean; onPress: () => void; hint?: string }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      {...(hint ? { accessibilityHint: hint } : null)}
      onPress={onPress}
      style={({ pressed }) => ({ minHeight: minTapTarget, justifyContent: 'center', opacity: pressed ? opacity.pressed : 1 })}
    >
      <View
        style={{
          paddingHorizontal: space.xs,
          paddingVertical: space.xxs,
          borderRadius: radius.card,
          ...(active ? { backgroundColor: colors.primary } : null),
        }}
      >
        <Text variant="label" color={active ? 'onPrimary' : 'textMuted'} numberOfLines={1}>
          {label}
        </Text>
      </View>
    </Pressable>
  );
}
