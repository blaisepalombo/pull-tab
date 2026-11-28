import { memo } from 'react';
import { Pressable, View } from 'react-native';
import type { Drink } from '@app/shared/types';
import { formatCatalogNumber } from '../format/format';
import { opacity, radius, size, space, stroke, useTheme } from '../theme';
import { Text } from '../ui/Text';
import { CanIllustration, MissingCan } from './CanIllustration';
import type { CanShape } from './canShape';
import { drinkTags } from './tags';

interface Props {
  drink: Drink;
  brandName: string;
  logged: boolean;
  /** Fixed so every grid row lines up, including a short last row. */
  width: number;
  /** Grows with large system text (see `gridLayout`). */
  height?: number;
  can?: { width: number; height: number };
  /** Reserved height for the two-line flavor (see `gridLayout`). */
  flavorHeight?: number;
  /** The can's silhouette, from the drink's sizes (canShape). */
  shape?: CanShape;
  onPress: (drinkId: string) => void;
}

/**
 * A catalogue card in the collection grid. Every card names its flavor; a drink not yet found
 * shows it muted, and the dashed outline is what says "not found" (principle 5).
 */
export const SpecimenCard = memo(function SpecimenCard({ drink, brandName, logged, width, height = size.gridCardHeight, can = size.canGrid, flavorHeight, shape, onPress }: Props) {
  const { colors } = useTheme();
  const number = formatCatalogNumber(drink.catalogNumber);
  // A drink you added that isn't reviewed yet (D-37) shows that in place of its number.
  const pending = drink.status === 'pending';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[
        pending ? 'pending review' : number,
        `${brandName} ${drink.flavor}`,
        ...drinkTags(drink),
        logged ? 'in your collection' : 'not yet found',
      ].join(', ')}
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
      <Text variant="catalogNumber" color="textMuted" numberOfLines={1}>
        {pending ? 'Pending' : number}
      </Text>
      {/* No flavor on the can at grid size: it would be unreadable, and the card prints it below. */}
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        {logged ? (
          <CanIllustration colors={drink.colors} mark={brandName} brandId={drink.brandId} {...(shape ? { shape } : null)} {...can} />
        ) : (
          <MissingCan {...(shape ? { shape } : null)} {...can} />
        )}
      </View>
      <View style={{ borderTopWidth: stroke.hairline, borderTopColor: colors.line, paddingTop: space.xxs }}>
        <Text variant="brandTag" color={logged ? 'text' : 'textMuted'} numberOfLines={1}>
          {brandName}
        </Text>
        <Text variant="caption" color={logged ? 'text' : 'textMuted'} numberOfLines={2} style={flavorHeight ? { minHeight: flavorHeight } : null}>
          {drink.flavor}
        </Text>
      </View>
    </Pressable>
  );
});
