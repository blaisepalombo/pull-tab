import { parseHex } from '@app/shared/tokens';

/** A token color at an opacity token, as an rgba() string. */
export function withAlpha(hex: string, alpha: number): string {
  const [r, g, b] = parseHex(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
