import { View } from 'react-native';
import type { CollectionEntry, Drink, Id } from '@app/shared/types';
import { size, space, stroke, useTheme } from '../theme';

/**
 * One square per drink in the brand's set: filled for logged (including the new one),
 * outlines for the rest, smaller than rating squares so the two never read alike. The accent stays
 * reserved for the Logged mark (principle 1). It describes the collection, not how much you drink (D-12).
 */
export function SetProgress({ drinks, entries }: { drinks: Drink[]; entries: ReadonlyMap<Id, CollectionEntry> }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.xxs }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {drinks.map((d) => {
        const logged = entries.has(d.id);
        return (
          <View
            key={d.id}
            style={{
              width: size.setMark,
              height: size.setMark,
              ...(logged
                ? { backgroundColor: colors.text }
                : { borderWidth: stroke.hairline, borderColor: colors.lineStrong }),
            }}
          />
        );
      })}
    </View>
  );
}
