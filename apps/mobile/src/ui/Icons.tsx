import Svg, { Path } from 'react-native-svg';
import { size, useTheme, type ColorTokens } from '../theme';

/** One line-icon family: 24×24 grid, round caps, the token stroke. */
interface IconProps {
  color?: keyof ColorTokens;
  small?: boolean;
}

function Icon({ d, color = 'text', small }: IconProps & { d: string }) {
  const { colors } = useTheme();
  const s = small ? size.iconSmall : size.icon;
  return (
    <Svg viewBox="0 0 24 24" width={s} height={s} fill="none">
      <Path d={d} stroke={colors[color]} strokeWidth={size.iconStroke} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

export const ScanIcon = (p: IconProps) => (
  <Icon {...p} d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M7 12h10" />
);
export const BackIcon = (p: IconProps) => <Icon {...p} d="M15 5l-7 7 7 7" />;
export const ChevronIcon = (p: IconProps) => <Icon {...p} d="M9 5l7 7-7 7" />;
