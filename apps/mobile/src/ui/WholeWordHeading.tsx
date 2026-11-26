import { useState } from 'react';
import { View } from 'react-native';
import type { TextVariant } from '../theme';
import { useFontScale } from '../theme/fontScale';
import { Text, type TextProps } from './Text';
import { wholeWordScale } from './wholeWords';

type DisplayVariant = Extract<TextVariant, 'displayLarge' | 'display' | 'displaySmall'>;

interface Props extends Omit<TextProps, 'variant' | 'children'> {
  variant: DisplayVariant;
  children: string;
}

/**
 * A display heading that wraps only between words. It measures its width, then shrinks just
 * enough that the longest word fits on a line (never below MIN_DISPLAY_SCALE). Hidden for the
 * first frame, before the width is known, so a mid-word break never flashes.
 */
export function WholeWordHeading({ variant, children, style, ...rest }: Props) {
  const fontScale = useFontScale();
  const [width, setWidth] = useState(0);
  const scale = wholeWordScale(children, variant, width, fontScale);
  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ alignSelf: 'stretch', opacity: width > 0 ? 1 : 0 }}>
      <Text
        {...rest}
        variant={variant}
        sizeScale={scale}
        // Whole words move together: no hyphenation, no mid-word breaks.
        lineBreakStrategyIOS="standard"
        textBreakStrategy="simple"
        android_hyphenationFrequency="none"
        style={style}
      >
        {children}
      </Text>
    </View>
  );
}
