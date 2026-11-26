import Svg, { Rect, Text as SvgText } from 'react-native-svg';
import type { DrinkColors } from '@app/shared/types';
import { fontFamily } from '@app/shared/tokens';
import { can, stroke, useTheme } from '../theme';
import { canPalette } from './canColors';
import { BAND, layoutMark } from './canMark';

/**
 * Can geometry in the 64×128 viewBox from the approved mockup. These are drawing
 * coordinates, scaled to the token sizes in `size.can*`, not layout values.
 */
const G = {
  viewBox: '0 0 64 128',
  lid: { x: 10, y: 0, width: 44, height: 9, rx: 3 },
  body: { x: 4, y: 6, width: 56, height: 118, rx: 7 },
  band: { x: 4, y: 46, width: 56, height: 40 },
  highlight: { x: 11, y: 12, width: 4, height: 106, rx: 2 },
  /** Half a stroke in, so the outline sits inside the shape. */
  inset: 0.5,
} as const;

interface Props {
  colors: DrinkColors;
  /** The brand, printed on the band in uppercase and fitted to it (see canMark). */
  mark: string;
  width: number;
  height: number;
}

/** The illustrated can (D-10): template shape + the drink's colors + the brand mark. */
export function CanIllustration({ colors, mark, width, height }: Props) {
  const theme = useTheme();
  const p = canPalette(colors);
  const layout = layoutMark(mark);
  return (
    <Svg viewBox={G.viewBox} width={width} height={height}>
      <Rect {...G.lid} fill={p.rim} />
      <Rect {...G.body} fill={p.body} stroke={theme.colors.line} strokeWidth={stroke.hairline} />
      {/* The highlight runs under the band, so it never washes out the brand mark. */}
      <Rect {...G.highlight} fill={p.highlight} fillOpacity={can.highlightOpacity} />
      <Rect {...G.band} fill={p.band} />
      {layout.lines.map((line) => (
        <SvgText
          key={line.y}
          x={BAND.centerX}
          y={line.y}
          textAnchor="middle"
          fontSize={layout.fontSize}
          letterSpacing={layout.letterSpacing}
          fontFamily={fontFamily.uiSemiBold}
          fill={p.mark}
        >
          {line.text}
        </SvgText>
      ))}
    </Svg>
  );
}

/** A can not yet found (principle 5): no fill, a dashed outline. */
export function MissingCan({ width, height }: { width: number; height: number }) {
  const { colors } = useTheme();
  const dash = stroke.dash.join(' ');
  const i = G.inset;
  return (
    <Svg viewBox={G.viewBox} width={width} height={height}>
      <Rect
        x={G.lid.x + i}
        y={G.lid.y + i}
        width={G.lid.width - 2 * i}
        height={G.lid.height - 2 * i}
        rx={G.lid.rx}
        fill="none"
        stroke={colors.lineStrong}
        strokeWidth={stroke.hairline}
        strokeDasharray={dash}
      />
      <Rect
        x={G.body.x + i}
        y={G.body.y + i}
        width={G.body.width - 2 * i}
        height={G.body.height - 2 * i}
        rx={G.body.rx}
        fill="none"
        stroke={colors.lineStrong}
        strokeWidth={stroke.hairline}
        strokeDasharray={dash}
      />
    </Svg>
  );
}
