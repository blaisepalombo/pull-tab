import { AccessibilityInfo } from 'react-native';
import { render } from '@testing-library/react-native';
import { useTabPressScrollToTop } from './useTabPressScrollToTop';

type Listener = (e: { defaultPrevented?: boolean }) => void;
const mockListeners: Listener[] = [];
const mockNav = { focused: true };
jest.mock('expo-router', () => ({
  useNavigation: () => ({
    isFocused: () => mockNav.focused,
    addListener: (_: string, l: Listener) => {
      mockListeners.push(l);
      return () => mockListeners.splice(mockListeners.indexOf(l), 1);
    },
  }),
}));

function Probe({ list }: { list: { scrollToOffset: jest.Mock } }) {
  useTabPressScrollToTop({ current: list });
  return null;
}

const press = async (e: { defaultPrevented?: boolean } = {}) => {
  mockListeners.forEach((l) => l(e));
  await new Promise((r) => setImmediate(r));
};

describe('useTabPressScrollToTop', () => {
  beforeEach(() => {
    mockListeners.length = 0;
    mockNav.focused = true;
  });
  afterEach(() => jest.restoreAllMocks());

  it('scrolls the focused tab to the top, animated', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    const list = { scrollToOffset: jest.fn() };
    await render(<Probe list={list} />);
    await press();
    expect(list.scrollToOffset).toHaveBeenCalledWith({ offset: 0, animated: true });
  });

  it('jumps without animating when reduced motion is on', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    const list = { scrollToOffset: jest.fn() };
    await render(<Probe list={list} />);
    await press();
    expect(list.scrollToOffset).toHaveBeenCalledWith({ offset: 0, animated: false });
  });

  it('ignores presses while another tab is showing, or when prevented', async () => {
    const list = { scrollToOffset: jest.fn() };
    await render(<Probe list={list} />);
    await press({ defaultPrevented: true });
    mockNav.focused = false;
    await press();
    expect(list.scrollToOffset).not.toHaveBeenCalled();
  });
});
