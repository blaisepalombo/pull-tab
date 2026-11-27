import { useId } from 'react';
import Svg, { ClipPath, Defs, G, Rect, Text as SvgText } from 'react-native-svg';
import type { DrinkColors } from '@app/shared/types';
import { contrastRatio, fontFamily } from '@app/shared/tokens';
import { can, stroke, useTheme } from '../theme';
import { canPalette } from './canColors';
import { layoutLabel } from './canLabel';
import { motifFor } from './canMotif';
import { bandBox, centeredViewBox, SHAPES, type CanShape, type Rect as Box } from './canShape';

/** Half a stroke in, so an outline sits inside the shape. */
const INSET = 0.5;
/** Accent is only used for a motif when it stands apart from the body; else the band color is. */
const MOTIF_MIN_CONTRAST = 1.25;
/** Stripe thickness and its gap below the band (viewBox units). */
const STRIPE = { height: 2, below: 3 };
/** The vertical highlight: inset from the body's left and top edges, and its width (viewBox units). */
const HIGHLIGHT = { left: 7, top: 6, width: 4, rx: 2 };

interface Props {
  colors: DrinkColors;
  /** The brand, printed on the band in uppercase and fitted to it (see canMark). */
  mark: string;
  /** Printed small under the brand. Omit for a brand-only label. */
  flavor?: string;
  /** Picks the brand's motif; the same brand always draws the same way. */
  brandId?: string;
  /** From the drink's sizes (canShape). The 12 oz can when unknown. */
  shape?: CanShape;
  width: number;
  height: number;
}

/**
 * The illustrated can (D-10, #28), the only can image in the app: the drink's shape, its
 * colors, the brand's motif, and a label with the brand and flavor.
 */
export function CanIllustration({ colors, mark, flavor = '', brandId = mark, shape = 'standard', width, height }: Props) {
  const theme = useTheme();
  const clipId = `can${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const p = canPalette(colors);
  const g = SHAPES[shape];
  const motif = motifFor(brandId);
  const band = bandBox(shape, motif.band);
  const label = layoutLabel(mark, flavor, band);
  const bandTop = band.centerY - band.height / 2;
  const bandBottom = bandTop + band.height;
  const motifColor = contrastRatio(colors.accent, p.body) >= MOTIF_MIN_CONTRAST ? colors.accent : p.band;
  const body = g.body;

  return (
    <Svg viewBox={centeredViewBox(shape)} width={width} height={height}>
      <Defs>
        <ClipPath id={clipId}>
          <Rect {...body} />
        </ClipPath>
      </Defs>
      <Rect {...g.lid} fill={p.rim} />
      {g.neck ? <Rect {...g.neck} fill={p.body} /> : null}
      <Rect {...body} fill={p.body} />
      <G clipPath={`url(#${clipId})`}>
        {motif.extra === 'topBlock' ? <Rect x={body.x} y={body.y} width={body.width} height={bandTop - body.y} fill={motifColor} /> : null}
        {motif.extra === 'split' ? <Rect x={body.x} y={bandBottom} width={body.width} height={body.y + body.height - bandBottom} fill={motifColor} /> : null}
        {/* The highlight runs under the band, so it never washes out the label. */}
        <Rect x={body.x + HIGHLIGHT.left} y={body.y + HIGHLIGHT.top} width={HIGHLIGHT.width} height={body.height - 2 * HIGHLIGHT.top} rx={HIGHLIGHT.rx} fill={p.highlight} fillOpacity={can.highlightOpacity} />
        <Rect x={body.x} y={bandTop} width={body.width} height={band.height} fill={p.band} />
        {motif.extra === 'stripe' ? <Rect x={body.x} y={bandBottom + STRIPE.below} width={body.width} height={STRIPE.height} fill={motifColor} /> : null}
      </G>
      <Rect {...body} fill="none" stroke={theme.colors.lineStrong} strokeWidth={stroke.hairline} />
      {label.brand.lines.map((line) => (
        <SvgText
          key={`b${line.y}`}
          x={band.centerX}
          y={line.y}
          textAnchor="middle"
          fontSize={label.brand.fontSize}
          letterSpacing={label.brand.letterSpacing}
          fontFamily={fontFamily.uiSemiBold}
          fill={p.mark}
        >
          {line.text}
        </SvgText>
      ))}
      {label.flavor.lines.map((line) => (
        <SvgText
          key={`f${line.y}`}
          x={band.centerX}
          y={line.y}
          textAnchor="middle"
          fontSize={label.flavor.fontSize}
          letterSpacing={label.flavor.letterSpacing}
          fontFamily={fontFamily.ui}
          fill={p.mark}
        >
          {line.text}
        </SvgText>
      ))}
    </Svg>
  );
}

/** A can not yet found (principle 5): no fill, a dashed outline of its shape. */
export function MissingCan({ shape = 'standard', width, height }: { shape?: CanShape; width: number; height: number }) {
  const { colors } = useTheme();
  const g = SHAPES[shape];
  const parts: Box[] = [g.lid, ...(g.neck ? [g.neck] : []), g.body];
  return (
    <Svg viewBox={centeredViewBox(shape)} width={width} height={height}>
      {parts.map((r) => (
        <Rect
          key={`${r.x},${r.y}`}
          x={r.x + INSET}
          y={r.y + INSET}
          width={r.width - 2 * INSET}
          height={r.height - 2 * INSET}
          rx={r.rx}
          fill="none"
          stroke={colors.lineStrong}
          strokeWidth={stroke.hairline}
          strokeDasharray={stroke.dash.join(' ')}
        />
      ))}
    </Svg>
  );
}
