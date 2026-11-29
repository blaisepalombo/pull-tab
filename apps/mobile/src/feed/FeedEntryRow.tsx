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
  /** Someone else's post: report it, or hide them (D-39). */
  onReport: (entry: FeedEntry) => void;
  /** Your own post: delete it. The log stays. */
  onDelete?: (entry: FeedEntry) => void;
  /** The can's silhouette, from the drink's sizes (canShape). */
  shape?: CanShape;
}

/**
 * One post in the feed (D-20, D-39): who, when, the drink, the log's rating, the note, and an
 * optional photo. Your own posts offer Delete; others' offer Report. Without a photo the drink's illustrated can stands in at the left,
 * so text-only entries still have a picture. Never shows a location.
 */
export const FeedEntryRow = memo(function FeedEntryRow({ entry, drink, brand, now, onOpenDrink, onReport, onDelete, shape = 'standard' }: Props) {
  const { colors } = useTheme();
  const brandName = brand?.name ?? '';
  const ago = formatAgo(entry.postedAt, now);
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
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={entry.isMine ? 'Delete your post' : `Report ${entry.user.displayName}'s post`}
          onPress={() => (entry.isMine ? onDelete?.(entry) : onReport(entry))}
          style={({ pressed }) => ({
            minHeight: minTapTarget,
            minWidth: minTapTarget,
            justifyContent: 'center',
            alignItems: 'flex-end',
            marginVertical: -space.sm,
            opacity: pressed ? opacity.pressed : 1,
          })}
        >
          <Text variant="dataSmall" color="textMuted">
            {entry.isMine ? 'Delete' : 'Report'}
          </Text>
        </Pressable>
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
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${entry.user.displayName} posted ${brandName} ${drink.flavor}, ${ago}`}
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
      </View>

      {entry.note ? <Text variant="body">{entry.note}</Text> : null}
    </View>
  );
});
