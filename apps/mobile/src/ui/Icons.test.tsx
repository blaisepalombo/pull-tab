import * as fs from 'fs';
import * as path from 'path';
import { render } from '@testing-library/react-native';
import { ThemeProvider, size } from '../theme';
import { ink, paper } from '@app/shared/tokens';
import * as Icons from './Icons';
import { hiddenFromScreenReaders } from './Icons';

// Plain host elements keep the props the icon passes (react-native-svg would turn colors into integers).
jest.mock('react-native-svg', () => {
  const { createElement } = jest.requireActual<typeof import('react')>('react');
  return {
    __esModule: true,
    default: (p: object & { children?: unknown }) => createElement('Svg', p),
    Path: (p: object) => createElement('Path', p),
  };
});

/** Other screens import these by name; renaming one breaks them. */
const EXPORTS = [
  'ScanIcon',
  'PersonIcon',
  'ChevronDownIcon',
  'BackIcon',
  'ChevronIcon',
  'PlusIcon',
  'CheckIcon',
  'PencilIcon',
  'NewspaperIcon',
  'SquaresFourIcon',
] as const;

/** The Svg and Path an icon renders, read from their own props (before react-native-svg converts colors). */
async function draw(element: React.ReactElement, theme: 'paper' | 'ink' = 'paper') {
  const { toJSON } = await render(<ThemeProvider override={theme}>{element}</ThemeProvider>);
  const svg = toJSON() as { props: Record<string, unknown>; children: { props: Record<string, string> }[] };
  return { svg: svg.props, path: svg.children[0]!.props };
}

describe('Icons', () => {
  it('keeps every export name', async () => {
    for (const name of EXPORTS) expect(typeof Icons[name]).toBe('function');
    const icons = Object.keys(Icons).filter((k) => k.endsWith('Icon'));
    expect(icons.sort()).toEqual([...EXPORTS].sort());
  });

  it.each(EXPORTS)('%s draws a filled Phosphor glyph in the theme color, hidden from screen readers', async (name) => {
    const Icon = Icons[name];
    const { svg, path: glyph } = await draw(<Icon />);
    expect(svg.viewBox).toBe('0 0 256 256');
    expect(svg.accessibilityElementsHidden).toBe(true);
    expect(svg.importantForAccessibility).toBe('no-hide-descendants');
    expect(glyph.fill).toBe(paper.text);
    expect(glyph.stroke).toBeUndefined();
    expect(glyph.d).toMatch(/^M/);
  });

  it('hides icons from screen readers on web with aria-hidden, not native-only props', () => {
    expect(hiddenFromScreenReaders('web')).toEqual({ 'aria-hidden': true });
    expect(hiddenFromScreenReaders('android')).toEqual({ accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' });
  });

  it('follows the theme', async () => {
    expect((await draw(<Icons.CheckIcon color="textMuted" />, 'ink')).path.fill).toBe(ink.textMuted);
  });

  it('sizes: standard, small, and the larger tab size', async () => {
    const width = async (el: React.ReactElement) => (await draw(el)).svg.width;
    expect(await width(<Icons.ScanIcon />)).toBe(size.icon);
    expect(await width(<Icons.ChevronDownIcon small />)).toBe(size.iconSmall);
    expect(await width(<Icons.NewspaperIcon tab />)).toBe(size.tabIcon.newspaper);
    expect(await width(<Icons.SquaresFourIcon tab />)).toBe(size.tabIcon.squaresFour);
  });

  it('ships the Phosphor MIT notice with the vendored paths', async () => {
    const notice = fs.readFileSync(path.join(__dirname, 'icons', 'LICENSE-Phosphor.txt'), 'utf8');
    expect(notice).toContain('MIT License');
    expect(notice).toContain('Copyright (c) 2023 Phosphor Icons');
  });
});
