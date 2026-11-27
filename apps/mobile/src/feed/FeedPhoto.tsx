import { Image, View } from 'react-native';
import type { Drink, FeedPhoto as Photo } from '@app/shared/types';
import { CanIllustration } from '../drink/CanIllustration';
import type { CanShape } from '../drink/canShape';
import { radius, size, useTheme } from '../theme';

/** Example entries point here instead of a real upload, until photos are stored in R2 (D-20). */
export const DEMO_PHOTO_SCHEME = 'demo-photo:';

/** Tallest and widest shapes a feed photo is shown at, so one odd photo can't take over the list. */
const TALLEST = 1;
const WIDEST = 1.91;

export function photoAspect(photo: Photo): number {
  const ratio = photo.width > 0 && photo.height > 0 ? photo.width / photo.height : 1;
  return Math.min(WIDEST, Math.max(TALLEST, ratio));
}

/** A user's photo on a feed entry, full width at its own shape (clamped). */
export function FeedPhoto({ photo, drink, brandName, label, shape = 'standard' }: { photo: Photo; drink: Drink; brandName: string; label: string; shape?: CanShape }) {
  const { colors } = useTheme();
  const frame = {
    width: '100%' as const,
    aspectRatio: photoAspect(photo),
    borderRadius: radius.card,
    overflow: 'hidden' as const,
    backgroundColor: colors.well,
  };
  if (photo.url.startsWith(DEMO_PHOTO_SCHEME)) {
    // Stand-in for an uploaded photo: the drink's can on its own band color (principle 2).
    return (
      <View accessible accessibilityLabel={label} style={[frame, { backgroundColor: drink.colors.secondary, alignItems: 'center', justifyContent: 'center' }]}>
        <CanIllustration colors={drink.colors} mark={brandName} flavor={drink.flavor} brandId={drink.brandId} shape={shape} {...size.canHero} />
      </View>
    );
  }
  return <Image accessibilityLabel={label} source={{ uri: photo.url }} resizeMode="cover" style={frame} />;
}
