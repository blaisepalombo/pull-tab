import { memo } from 'react';
import { Pressable, View } from 'react-native';
import type { Brand, Drink, FeedEntry } from '@app/shared/types';
import { CanIllustration } from '../drink/CanIllustration';
import type { CanShape } from '../drink/canShape';
import { formatAgo } from '../format/format';
import { minTapTarget, opacity, radius, size, space, stroke, useTheme } from '../theme';
import { RatingMarks } from '../ui/RatingMarks';
import { Text } from '../ui/Text';
import { FeedPhoto } from './FeedPhoto';

interface Props {
  entry: FeedEntry;
  drink: Drink;
  brand: Brand | undefined;
  now: Date;
  onOpenDrink: (drinkId: string) => void;
  onReport: (entry: FeedEntry) => void;
  /** The can's silhouette, from the drink's sizes (canShape). */
  shape?: CanShape;
}

/**
 * One log in the feed (D-20): who, when, the drink, their rating and note, and an
 * optional photo. Without a photo the drink's illustrated can stands in at the left,
 * so text-only entries still have a picture. Never shows a location.
 */
export const FeedEntryRow = memo(function FeedEntryRow({ entry, drink, brand, now, onOpenDrink, onReport, shape = 'standard' }: Props) {
  const { colors } = useTheme();
  const brandName = brand?.name ?? '';
  const ago = formatAgo(entry.loggedAt, now);
  const photo = entry.photo ?? null;

  return (
    <View
      style={{
        paddingVertical: space.md,
        gap: space.sm,
        borderBottomWidth: stroke.hairline,
        borderBottomColor: colors.line,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
        <View
          style={{
            width: size.avatar,
            height: size.avatar,
            borderRadius: radius.full,
            backgroundColor: colors.well,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Text variant="label" color="textMuted">
            {entry.user.displayName.charAt(0).toUpperCase()}
          </Text>
        </View>
        <Text variant="label" numberOfLines={1} style={{ flex: 1 }}>
          {entry.user.displayName}
        </Text>
        <Text variant="dataSmall" color="textMuted">
          {ago}
        </Text>
      </View>

      {photo ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => onOpenDrink(drink.id)}
          style={({ pressed }) => ({ opacity: pressed ? opacity.pressed : 1 })}
        >
          <FeedPhoto
            photo={photo}
            drink={drink}
            shape={shape}
            brandName={brandName}
            label={`Photo of ${brandName} ${drink.flavor} by ${entry.user.displayName}`}
          />
        </Pressable>
      ) : null}
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: space.sm }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${entry.user.displayName} logged ${brandName} ${drink.flavor}, ${ago}`}
          onPress={() => onOpenDrink(drink.id)}
          style={({ pressed }) => ({
            flex: 1,
            opacity: pressed ? opacity.pressed : 1,
          })}
        >
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: space.sm,
            }}
          >
            {photo ? null : (
              <View
                style={{
                  backgroundColor: colors.well,
                  borderRadius: radius.card,
                  padding: space.xs,
                }}
              >
                <CanIllustration colors={drink.colors} mark={brandName} brandId={drink.brandId} shape={shape} {...size.canGrid} />
              </View>
            )}
            <View style={{ flex: 1, gap: space.xxs }}>
              <Text variant="brandTag" color="textMuted">
                {brandName}
              </Text>
              <Text variant="title">{drink.flavor}</Text>
              {entry.rating ? <RatingMarks value={entry.rating} /> : null}
            </View>
          </View>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Report ${entry.user.displayName}'s entry`}
          onPress={() => onReport(entry)}
          style={({ pressed }) => ({
            minHeight: minTapTarget,
            minWidth: minTapTarget,
            justifyContent: 'center',
            alignItems: 'flex-end',
            opacity: pressed ? opacity.pressed : 1,
          })}
        >
          <Text variant="caption" color="textMuted">
            Report
          </Text>
        </Pressable>
      </View>

      {entry.note ? <Text variant="body">{entry.note}</Text> : null}
    </View>
  );
});
