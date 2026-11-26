import { largeTextScale, text, type TextVariant } from '@app/shared/tokens';
import { size, space } from '../theme';
import { effectiveScale } from '../theme/fontScale';

/** The text rows on a specimen card, top to bottom: number, brand, and a flavor of up to two lines. */
const CARD_LINES: TextVariant[] = ['catalogNumber', 'brandTag', 'caption', 'caption'];
const FLAVOR_LINES = 2;

export interface GridLayout {
  columns: number;
  cardWidth: number;
  cardHeight: number;
  /** The can grows with the wider 2-column card, so it still outweighs the text. */
  can: { width: number; height: number };
  /** Room for two flavor lines at the current text size, so every card lines up. */
  flavorHeight: number;
  /** Card height plus the gap below it, for FlatList's fixed row layout. */
  rowHeight: number;
}

/**
 * Collection grid sizes for a screen width and system text size. Above `largeTextScale`
 * the grid drops to 2 columns so each line has room, and cards grow by exactly the
 * extra height their (capped) text needs, so the can keeps its space.
 */
export function gridLayout(screenWidth: number, fontScale: number): GridLayout {
  const columns = fontScale > largeTextScale ? size.gridColumnsLargeText : size.gridColumns;
  const cardWidth = widthFor(screenWidth, columns);
  const canScale = Math.min(MAX_CAN_SCALE, cardWidth / widthFor(screenWidth, size.gridColumns));
  // Keep the can on the 1:2 shape of its viewBox.
  const canWidth = Math.round(size.canGrid.width * canScale);
  const can = { width: canWidth, height: canWidth * 2 };
  const extraText = CARD_LINES.reduce((sum, v) => sum + text[v].lineHeight * (effectiveScale(v, fontScale) - 1), 0);
  const cardHeight = size.gridCardHeight + (can.height - size.canGrid.height) + Math.ceil(extraText);
  const flavorHeight = Math.ceil(FLAVOR_LINES * text.caption.lineHeight * effectiveScale('caption', fontScale));
  return { columns, cardWidth, cardHeight, can, flavorHeight, rowHeight: cardHeight + space.xs };
}

/** A 2-column card is about 1.5× wider; the can follows, up to this much. */
const MAX_CAN_SCALE = 1.5;

function widthFor(screenWidth: number, columns: number): number {
  return Math.floor((screenWidth - 2 * space.gutter - (columns - 1) * space.xs) / columns);
}
