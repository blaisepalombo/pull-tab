import { View } from 'react-native';
import type { CollectionEntry, Drink, Id } from '@app/shared/types';
import { size, space, stroke, useTheme } from '../theme';

/**
 * One square per drink in the brand's set: filled for logged, the new one in stamp
 * ink, outlines for the rest. It describes the collection, not how much you drink (D-12).
 */
export function SetProgress({ drinks, entries, newDrinkId }: { drinks: Drink[]; entries: ReadonlyMap<Id, CollectionEntry>; newDrinkId: Id }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.xxs }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {drinks.map((d) => {
        const isNew = d.id === newDrinkId;
        const logged = entries.has(d.id);
        return (
          <View
            key={d.id}
            style={{
              width: size.ratingMark,
              height: size.ratingMark,
              ...(isNew
                ? { backgroundColor: colors.stamp }
                : logged
                  ? { backgroundColor: colors.text }
                  : { borderWidth: stroke.hairline, borderColor: colors.lineStrong }),
            }}
          />
        );
      })}
    </View>
  );
}
