import { StyleSheet } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { ink, paper } from '@app/shared/tokens';
import { minTapTarget, radius, size, space, stroke, ThemeProvider } from '../theme';
import { TabBar } from './TabBar';

const ROUTES = [
  { key: 'index-1', name: 'index', title: 'Feed' },
  { key: 'scan-1', name: 'scan', title: 'Scan' },
  { key: 'collection-1', name: 'collection', title: 'Collection' },
];

async function renderBar({ index = 0, theme = 'paper', bottomInset = 34, prevented = false } = {} as {
  index?: number;
  theme?: 'paper' | 'ink';
  bottomInset?: number;
  prevented?: boolean;
}) {
  const emit = jest.fn(() => ({ defaultPrevented: prevented }));
  const navigateToTab = jest.fn();
  const props = {
    state: { index, routes: ROUTES.map(({ key, name }) => ({ key, name })) },
    descriptors: Object.fromEntries(ROUTES.map((r) => [r.key, { options: { title: r.title } }])),
    emitter: { emit },
    navigateToTab,
  } as unknown as BottomTabBarProps;
  await render(
    <SafeAreaProvider
      initialMetrics={{ frame: { x: 0, y: 0, width: 375, height: 812 }, insets: { top: 0, left: 0, right: 0, bottom: bottomInset } }}
    >
      <ThemeProvider override={theme}>
        <TabBar {...props} />
      </ThemeProvider>
    </SafeAreaProvider>,
  );
  return { emit, navigateToTab };
}

const styleOf = (testID: string) => StyleSheet.flatten(screen.getByTestId(testID).props.style);

describe('TabBar', () => {
  it('shows three icon-only tabs, Feed, Scan, Collection, named for screen readers', async () => {
    await renderBar();
    expect(screen.getAllByRole('tab').map((t) => t.props.accessibilityLabel)).toEqual(['Feed', 'Scan', 'Collection']);
    for (const word of [/feed/i, /scan/i, /collection/i]) expect(screen.queryByText(word)).toBeNull();
  });

  it('marks only the current tab selected', async () => {
    await renderBar({ index: 2 });
    expect(screen.getAllByRole('tab').map((t) => t.props.accessibilityState?.selected)).toEqual([false, false, true]);
  });

  it('lets the strip above and below the Scan button count as Scan', async () => {
    await renderBar();
    expect(screen.getByRole('tab', { name: 'Scan' }).props.hitSlop).toEqual({ top: space.xs, bottom: space.xs });
  });

  it('navigates to another tab and emits tabPress', async () => {
    const { emit, navigateToTab } = await renderBar({ index: 0 });
    await fireEvent.press(screen.getByRole('tab', { name: 'Collection' }));
    expect(emit).toHaveBeenCalledWith({ type: 'tabPress', target: 'collection-1', canPreventDefault: true });
    expect(navigateToTab).toHaveBeenCalledWith('collection-1');
  });

  it("doesn't navigate when the current tab is pressed again", async () => {
    const { emit, navigateToTab } = await renderBar({ index: 1 });
    await fireEvent.press(screen.getByRole('tab', { name: 'Scan' }));
    expect(emit).toHaveBeenCalled();
    expect(navigateToTab).not.toHaveBeenCalled();
  });

  it('respects a prevented tabPress', async () => {
    const { navigateToTab } = await renderBar({ index: 0, prevented: true });
    await fireEvent.press(screen.getByRole('tab', { name: 'Collection' }));
    expect(navigateToTab).not.toHaveBeenCalled();
  });

  it.each([
    ['paper', paper],
    ['ink', ink],
  ] as const)('underlines only the active side tab in ink (%s)', async (theme, colors) => {
    await renderBar({ index: 0, theme });
    expect(styleOf('tab-underline-index')).toMatchObject({ width: size.tabUnderline, height: stroke.rule, backgroundColor: colors.text });
    expect(styleOf('tab-underline-collection').backgroundColor).toBe('transparent');
    expect(screen.queryByTestId('tab-underline-scan')).toBeNull();
  });

  it('floats inset from the edges above the home indicator: card fill, hairline ink border, control radius, no shadow', async () => {
    await renderBar({ bottomInset: 34 });
    const bar = styleOf('tab-bar');
    expect(bar).toMatchObject({
      position: 'absolute',
      left: space.gutter,
      right: space.gutter,
      bottom: 34,
      height: size.tabBar,
      backgroundColor: paper.card,
      borderWidth: stroke.hairline,
      borderColor: paper.text,
      borderRadius: radius.control,
    });
    expect(Object.keys(bar).filter((k) => /shadow|elevation/i.test(k))).toEqual([]);
  });

  it('keeps every tab at least the minimum tap target', async () => {
    await renderBar();
    for (const tab of screen.getAllByRole('tab')) {
      const s = StyleSheet.flatten(tab.props.style);
      expect(Math.max(s.minHeight ?? 0, s.height ?? 0)).toBeGreaterThanOrEqual(minTapTarget);
      if (s.width !== undefined) expect(s.width).toBeGreaterThanOrEqual(minTapTarget);
    }
  });
});
