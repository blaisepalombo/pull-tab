import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import type { Gtin14 } from '@app/shared/gtin';
import { useServices } from '../data/services';
import { minTapTarget, opacity, radius, space, stroke, useTheme } from '../theme';
import { Button } from '../ui/Button';
import { Text } from '../ui/Text';
import { SIZE_CHOICES } from './SizeAnswerStore';

/**
 * "What size was it?" (owner, #11), asked once per barcode after a log when the size isn't
 * known. Logging never waits on it: the drink is already logged when this shows. It sits in the
 * log confirmation panel (D-41), which waits for `onSettled` (answered or skipped).
 */
export function SizePrompt({ gtin, onSettled }: { gtin: Gtin14; onSettled?: () => void }) {
  const { sizes, api, auth } = useServices();
  const [answered, setAnswered] = useState<'size' | 'skip' | null>(null);

  // Asked once: being shown counts, even if the user just moves on.
  useEffect(() => {
    void sizes.markAsked(gtin);
  }, [sizes, gtin]);

  const answer = (sizeMl: number | null) => {
    setAnswered(sizeMl === null ? 'skip' : 'size');
    onSettled?.();
    const userId = auth.getSnapshot()?.user.id;
    if (sizeMl === null || !userId) return;
    // Sent right away when it can be; otherwise the next sync sends it.
    void sizes.answer(gtin, sizeMl, userId).then(() => (api ? sizes.flush(api, userId) : undefined));
  };

  if (answered === 'skip') return null;
  if (answered === 'size') {
    return (
      <Text variant="bodySmall" color="textMuted" accessibilityLiveRegion="polite">
        Thanks. We'll add the size once it's confirmed.
      </Text>
    );
  }
  return (
    <View style={{ gap: space.xs }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text variant="label" accessibilityRole="header">
          What size was it? <Text variant="label" color="textMuted">fl oz</Text>
        </Text>
        {/* Pulled out by the compact button's own padding, so "Skip" lines up with the chips' right
            edge without reaching past the gutter. */}
        <View style={{ marginRight: -space.md }}>
          <Button kind="plain" compact label="Skip" accessibilityLabel="Skip the size question" onPress={() => answer(null)} />
        </View>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.xs }}>
        {SIZE_CHOICES.map(({ oz, ml }) => (
          <SizeChip key={oz} label={String(oz)} spoken={`${oz} fluid ounces`} onPress={() => answer(ml)} />
        ))}
      </View>
    </View>
  );
}

/** A compact choice: all six fit on one row at phone width, and they wrap at large text sizes. */
function SizeChip({ label, spoken, onPress }: { label: string; spoken: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={spoken}
      onPress={onPress}
      style={({ pressed }) => ({
        flexGrow: 1,
        flexBasis: 'auto',
        minWidth: minTapTarget,
        paddingHorizontal: space.xs,
        minHeight: minTapTarget,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: stroke.hairline,
        borderColor: colors.text,
        borderRadius: radius.control,
        opacity: pressed ? opacity.pressed : 1,
      })}
    >
      <Text variant="data">{label}</Text>
    </Pressable>
  );
}
