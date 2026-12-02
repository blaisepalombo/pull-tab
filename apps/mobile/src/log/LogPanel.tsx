import { useEffect, useState } from 'react';
import { AccessibilityInfo, View } from 'react-native';
import Animated, { FadeIn, useReducedMotion } from 'react-native-reanimated';
import { SizePrompt } from '../scan/SizePrompt';
import { logConfirmation as timing, size, space } from '../theme';
import { Button } from '../ui/Button';
import { CheckIcon } from '../ui/Icons';
import { Text } from '../ui/Text';
import { confirmationText, logConfirmations, type LogConfirmation } from './logConfirmation';

interface Props {
  confirmation: LogConfirmation;
  /** "Brand Flavor", for screen readers; the page already shows it. */
  name: string;
  onUndo: () => void;
}

/**
 * The confirmation after "Drinking this" (D-41), in place of the button in the drink page's
 * bottom bar, so nothing floats over anything and a second tap can't log again. It holds while
 * the size question is open, then gives the button back after `visibleMs` (longer with a screen
 * reader, so Undo can be reached). It fades in, and with reduced motion just appears.
 */
export function LogPanel({ confirmation, name, onUndo }: Props) {
  const reduceMotion = useReducedMotion();
  const screenReader = useScreenReader();
  const [sizeSettled, setSizeSettled] = useState(false);
  const sizeOpen = confirmation.askSizeFor !== null && !sizeSettled;
  const text = confirmationText(confirmation.kind);

  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(`${text}, ${name}`);
    // Once per confirmation; the name never changes under it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [confirmation.id]);

  useEffect(() => {
    if (sizeOpen) return;
    const timer = setTimeout(() => logConfirmations.clear({ id: confirmation.id }), screenReader ? timing.screenReaderVisibleMs : timing.visibleMs);
    return () => clearTimeout(timer);
  }, [confirmation.id, sizeOpen, screenReader]);

  return (
    <Animated.View {...(reduceMotion ? null : { entering: FadeIn.duration(timing.fadeMs) })} style={{ gap: space.xs }}>
      {/* As tall as the button it replaces, so the bar doesn't jump. Undo wraps below at large text. */}
      <View style={{ minHeight: size.buttonHeight, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: space.xs }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs, flexShrink: 1 }} accessible accessibilityLabel={`${text}, ${name}`}>
          <CheckIcon color="logged" />
          <Text variant="body" style={{ flexShrink: 1 }}>
            {text}
          </Text>
        </View>
        {/* Pulled out by the compact button's padding, so "Undo" lines up with Skip and the chips'
            right edge; it stays on the right when it wraps at large text. */}
        <View style={{ marginLeft: 'auto', marginRight: -space.md }}>
          <Button kind="plain" compact label="Undo" accessibilityLabel={`Undo: ${name}`} onPress={onUndo} />
        </View>
      </View>
      {confirmation.askSizeFor ? <SizePrompt gtin={confirmation.askSizeFor} onSettled={() => setSizeSettled(true)} /> : null}
    </Animated.View>
  );
}

function useScreenReader(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    let live = true;
    void AccessibilityInfo.isScreenReaderEnabled()
      .then((v) => live && setOn(v))
      .catch(() => undefined);
    const sub = AccessibilityInfo.addEventListener('screenReaderChanged', setOn);
    return () => {
      live = false;
      sub.remove();
    };
  }, []);
  return on;
}
