import { Platform } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { size, useTheme, type ColorTokens } from '../theme';
import { phosphorPaths, type PhosphorGlyph } from './icons/phosphorPaths';

/** The one icon family: Phosphor, regular weight (D-40). Icons are decoration; the control carries the label. */
interface IconProps {
  color?: keyof ColorTokens;
  small?: boolean;
  /** The larger size for the Feed and Collection tabs. */
  tab?: boolean;
}

/** Keeps icons out of the accessibility tree. The native props reach the DOM on web, so web gets aria-hidden. */
const hidden =
  Platform.OS === 'web'
    ? ({ 'aria-hidden': true } as const)
    : ({ accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' } as const);

function Icon({ glyph, color = 'text', small, tab }: IconProps & { glyph: PhosphorGlyph }) {
  const { colors } = useTheme();
  const s = tab ? size.tabIcon : small ? size.iconSmall : size.icon;
  return (
    <Svg viewBox="0 0 256 256" width={s} height={s} {...hidden}>
      <Path d={phosphorPaths[glyph]} fill={colors[color]} />
    </Svg>
  );
}

export const ScanIcon = (p: IconProps) => <Icon {...p} glyph="barcode" />;
export const PersonIcon = (p: IconProps) => <Icon {...p} glyph="user" />;
export const ChevronDownIcon = (p: IconProps) => <Icon {...p} glyph="caretDown" />;
export const BackIcon = (p: IconProps) => <Icon {...p} glyph="caretLeft" />;
export const ChevronIcon = (p: IconProps) => <Icon {...p} glyph="caretRight" />;
export const PlusIcon = (p: IconProps) => <Icon {...p} glyph="plus" />;
export const CheckIcon = (p: IconProps) => <Icon {...p} glyph="check" />;
export const PencilIcon = (p: IconProps) => <Icon {...p} glyph="pencilSimple" />;
export const NewspaperIcon = (p: IconProps) => <Icon {...p} glyph="newspaper" />;
export const SquaresFourIcon = (p: IconProps) => <Icon {...p} glyph="squaresFour" />;
