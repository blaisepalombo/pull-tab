import { memo } from 'react';
import { Pressable, View } from 'react-native';
import { RARITY_LETTER, type Drink } from '@app/shared/types';
import { formatCatalogNumber } from '../format/format';
import { opacity, radius, size, space, stroke, useTheme } from '../theme';
import { Text } from '../ui/Text';
import { CanIllustration, MissingCan } from './CanIllustration';

interface Props {
  drink: Drink;
  brandName: string;
  logged: boolean;
  /** Fixed so every grid row lines up, including a short last row. */
  width: number;
  /** Grows with large system text (see `gridLayout`). */
  height?: number;
  can?: { width: number; height: number };
  onPress: (drinkId: string) => void;
}

/** A catalogue card in the collection grid. Not-yet-found drinks show only the dashed outline. */
export const SpecimenCard = memo(function SpecimenCard({ drink, brandName, logged, width, height = size.gridCardHeight, can = size.canGrid, onPress }: Props) {
  const { colors } = useTheme();
  const number = formatCatalogNumber(drink.catalogNumber);
  const name = logged ? drink.flavor : 'Not yet found';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${number}, ${brandName} ${drink.flavor}, ${drink.rarity}, ${logged ? 'in your collection' : 'not yet found'}`}
      onPress={() => onPress(drink.id)}
      style={({ pressed }) => ({
        width,
        height,
        backgroundColor: logged ? colors.card : colors.background,
        borderWidth: stroke.hairline,
        borderColor: colors.line,
        borderRadius: radius.card,
        padding: space.xs,
        gap: space.xxs,
        opacity: pressed ? opacity.pressed : 1,
      })}
    >
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.xxs }}>
        <Text variant="catalogNumber" color="textMuted" numberOfLines={1} style={{ flexShrink: 1 }}>
          {number}
        </Text>
        <Text variant="catalogNumber" color="textMuted" numberOfLines={1}>
          {RARITY_LETTER[drink.rarity]}
        </Text>
      </View>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        {logged ? (
          <CanIllustration colors={drink.colors} mark={brandName} {...can} />
        ) : (
          <MissingCan {...can} />
        )}
      </View>
      <View style={{ borderTopWidth: stroke.hairline, borderTopColor: colors.line, paddingTop: space.xxs }}>
        <Text variant="brandTag" color={logged ? 'text' : 'textMuted'} numberOfLines={1}>
          {brandName}
        </Text>
        <Text variant="caption" color={logged ? 'text' : 'textMuted'} numberOfLines={1}>
          {name}
        </Text>
      </View>
    </Pressable>
  );
});
