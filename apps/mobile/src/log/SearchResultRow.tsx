import { Pressable, View } from 'react-native';
import type { Drink } from '@app/shared/types';
import { formatCatalogNumber } from '../format/format';
import { minTapTarget, opacity, space, stroke, useTheme } from '../theme';
import { CheckIcon } from '../ui/Icons';
import { Text } from '../ui/Text';

interface Props {
  drink: Drink;
  brand: string;
  inCollection: boolean;
  onPress: () => void;
}

/** One search result: number, brand and flavor, and a check when it's in your collection. */
export function SearchResultRow({ drink, brand, inCollection, onPress }: Props) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${brand} ${drink.flavor}${inCollection ? ', in your collection' : ''}`}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: minTapTarget,
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.sm,
        paddingVertical: space.xs,
        paddingHorizontal: space.xs,
        borderBottomWidth: stroke.hairline,
        borderBottomColor: colors.line,
        opacity: pressed ? opacity.pressed : 1,
      })}
    >
      {/* A pending drink has no number yet (D-37). */}
      <Text variant="catalogNumber" color="textMuted">
        {drink.status === 'pending' ? 'Pending' : formatCatalogNumber(drink.catalogNumber)}
      </Text>
      <View style={{ flex: 1 }}>
        <Text variant="brandTag">{brand}</Text>
        <Text variant="body" numberOfLines={1}>
          {drink.flavor}
        </Text>
      </View>
      {inCollection ? <CheckIcon small color="logged" /> : null}
    </Pressable>
  );
}
