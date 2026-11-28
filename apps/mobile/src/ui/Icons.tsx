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
export const PersonIcon = (p: IconProps) => <Icon {...p} d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20c1.4-3.3 4.3-5 7.5-5s6.1 1.7 7.5 5" />;
export const ChevronDownIcon = (p: IconProps) => <Icon {...p} d="M6 9l6 6 6-6" />;
export const BackIcon = (p: IconProps) => <Icon {...p} d="M15 5l-7 7 7 7" />;
export const ChevronIcon = (p: IconProps) => <Icon {...p} d="M9 5l7 7-7 7" />;
export const PlusIcon = (p: IconProps) => <Icon {...p} d="M12 5v14M5 12h14" />;
export const CheckIcon = (p: IconProps) => <Icon {...p} d="M5 12.5l4.5 4.5L19 7.5" />;
export const PencilIcon = (p: IconProps) => <Icon {...p} d="M4 20h4L19.5 8.5a2.1 2.1 0 0 0-3-3L5 17v3zM14.5 7.5l3 3" />;
