import { Pressable, View } from 'react-native';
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

/** All / Logged / Missing / Rare, plus Brands at the right. The active option is filled ink. */
export function FilterBar({ filter, brandName, onStatus, onBrands }: Props) {
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs, paddingBottom: space.xxs }}>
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
    </View>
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
