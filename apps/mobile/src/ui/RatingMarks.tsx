import { Pressable, View } from 'react-native';
import { minTapTarget, size, space, stroke, useTheme } from '../theme';

const MAX = 5;

interface Props {
  value: number | null;
  /**
   * When set, each square is a 44pt tap target that selects that rating. Squares only select:
   * clearing a rating is its own action in the rating sheet (D-35), so a stray tap can't clear it.
   */
  onChange?: (rating: number) => void;
}

/** Rating as five squares: filled up to the rating, hairline outlines after. */
export function RatingMarks({ value, onChange }: Props) {
  const { colors } = useTheme();
  const rating = value ?? 0;
  // As the input (rating sheet), the squares are the largest thing on screen; read-only, they stay small.
  const side = onChange ? size.ratingMarkInput : size.ratingMark;

  const mark = (i: number) => (
    <View
      style={{
        width: side,
        height: side,
        ...(i <= rating
          ? { backgroundColor: colors.text }
          : { borderWidth: stroke.hairline, borderColor: colors.text }),
      }}
    />
  );

  const slots = Array.from({ length: MAX }, (_, k) => k + 1);

  if (!onChange) {
    return (
      <View
        accessible
        accessibilityLabel={value ? `Rated ${value} of ${MAX}` : 'Not rated'}
        style={{ flexDirection: 'row', gap: space.xxs }}
      >
        {slots.map((i) => (
          <View key={i}>{mark(i)}</View>
        ))}
      </View>
    );
  }

  return (
    <View accessibilityRole="radiogroup" accessibilityLabel="Rating" style={{ flexDirection: 'row' }}>
      {slots.map((i) => (
        <Pressable
          key={i}
          accessibilityRole="radio"
          accessibilityState={{ checked: i === rating }}
          accessibilityLabel={`${i} of ${MAX}`}
          onPress={() => onChange(i)}
          style={{ width: minTapTarget, height: minTapTarget, alignItems: 'flex-start', justifyContent: 'center' }}
        >
          {mark(i)}
        </Pressable>
      ))}
    </View>
  );
}
