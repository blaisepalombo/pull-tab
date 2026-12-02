/**
 * The drink page's "Drinking this" (D-36) and its confirmation panel with Undo (D-41). The panel
 * takes the button's place in the bottom bar, inside the page, so it shows whatever route opened
 * the page (a search result opens it inside the search modal on iOS).
 */
import { AccessibilityInfo } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import DrinkScreen from '../../app/drink/[id]';
import { StubAuthService } from '../data/auth/StubAuthService';
import { memoryTokenStore } from '../data/auth/TokenStore';
import { CatalogStore } from '../data/catalog/CatalogStore';
import { SeedCatalogSource } from '../data/catalog/SeedCatalogSource';
import { CollectionStore } from '../data/collection/CollectionStore';
import { Connection } from '../data/connection';
import { demoDrinkId } from '../data/seed/demoCatalog';
import { ServicesProvider, type Services } from '../data/services';
import { memoryStorage } from '../data/storage';
import { PendingDrinksStore } from '../data/catalog/PendingDrinksStore';
import { ReminderStore } from '../reminders/ReminderStore';
import { SizeAnswerStore } from '../scan/SizeAnswerStore';
import { logConfirmation as timing, ThemeProvider } from '../theme';
import { logConfirmations } from './logConfirmation';

// Only what the panel uses: the real module needs native worklets.
jest.mock('react-native-reanimated', () => {
  const { View } = require('react-native');
  const fade = { duration: () => fade };
  return { __esModule: true, default: { View }, FadeIn: fade, FadeOut: fade, useReducedMotion: () => false };
});
jest.mock('expo-haptics', () => ({ impactAsync: jest.fn(), selectionAsync: jest.fn(), ImpactFeedbackStyle: { Light: 'light' } }));

const mockParams: { id: string; gtin?: string } = { id: '' };
const mockPush = jest.fn();
const mockBack = jest.fn();
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => mockParams,
  // The page counts as focused while mounted, as it is on screen in these tests.
  useFocusEffect: (effect: () => void | (() => void)) => require('react').useEffect(effect, [effect]),
  useRouter: () => ({ push: mockPush, replace: jest.fn(), back: mockBack, canGoBack: () => true }),
}));

async function servicesSignedIn(): Promise<Services> {
  const storage = memoryStorage();
  const catalogSource = new SeedCatalogSource();
  const catalog = new CatalogStore(storage);
  await catalog.syncAll(catalogSource);
  let n = 0;
  const s: Services = {
    mode: 'seed',
    catalog,
    catalogSource,
    collection: new CollectionStore(storage, () => `log-${++n}`),
    auth: new StubAuthService(memoryTokenStore(), ['google']),
    sync: null,
    connection: new Connection(),
    api: null,
    sizes: new SizeAnswerStore(storage),
    reminders: new ReminderStore(storage, null),
    pending: new PendingDrinksStore(storage),
  };
  await s.auth.signIn('google');
  await s.collection.setUser(s.auth.getSnapshot()!.user.id);
  return s;
}

async function renderPage(s: Services) {
  return await render(
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 375, height: 812 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
      <ThemeProvider>
        <ServicesProvider services={s}>
          <DrinkScreen />
        </ServicesProvider>
      </ThemeProvider>
    </SafeAreaProvider>,
  );
}

afterEach(async () => {
  await act(() => logConfirmations.clear());
  jest.useRealTimers();
});

const drinkId = demoDrinkId(412);
const minuteAgo = () => new Date(Date.now() - 60_000).toISOString();
const press = async (label: RegExp) => {
  await act(async () => {
    fireEvent.press(screen.getByLabelText(label));
  });
};
const singleCan = (s: Services) => s.catalog.getSnapshot().variantsFor(drinkId).find((v) => v.packCount === 1)!.gtin;

describe('drink page: Drinking this and its confirmation (D-36, D-41)', () => {
  beforeEach(() => {
    mockParams.id = drinkId;
    delete mockParams.gtin;
    mockPush.mockClear();
    mockBack.mockClear();
  });

  it('puts the panel in place of the button, so a second tap cannot log again', async () => {
    const s = await servicesSignedIn();
    await renderPage(s);
    await press(/^Drinking this:/);
    expect(screen.getByText('New to your collection')).toBeTruthy();
    expect(screen.queryByLabelText(/^Drinking this:/)).toBeNull();
    expect(screen.getByLabelText(/^Undo: /)).toBeTruthy();
    expect(s.collection.getSnapshot().history.get(drinkId)?.count).toBe(1);
  });

  it('announces it with the drink name, and gives the button back after the visible time', async () => {
    jest.useFakeTimers();
    const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
    const s = await servicesSignedIn();
    await renderPage(s);
    await press(/^Drinking this:/);
    expect(announce).toHaveBeenCalledWith(expect.stringMatching(/^New to your collection, /));
    await act(() => jest.advanceTimersByTime(timing.visibleMs - 1));
    expect(screen.getByText('New to your collection')).toBeTruthy();
    await act(() => jest.advanceTimersByTime(1));
    expect(screen.getByLabelText(/^Drinking this:/)).toBeTruthy();
  });

  it('says "Saved" on another log of a drink already collected', async () => {
    const s = await servicesSignedIn();
    await s.collection.log({ drinkId, gtin: singleCan(s), seenAt: minuteAgo() });
    await renderPage(s);
    await press(/^Drinking this:/);
    expect(screen.getByText('Saved')).toBeTruthy();
  });

  it('Undo removes the only log, and the drink leaves the collection', async () => {
    const s = await servicesSignedIn();
    await renderPage(s);
    await press(/^Drinking this:/);
    await press(/^Undo: /);
    const snap = s.collection.getSnapshot();
    expect(snap.entries.has(drinkId)).toBe(false);
    expect(snap.logs.size).toBe(0);
    expect(s.collection.outbox()).toEqual([]);
    expect(screen.getByLabelText(/^Drinking this:/)).toBeTruthy();
    expect(screen.getByText('Not yet found')).toBeTruthy();
    expect(mockBack).not.toHaveBeenCalled();
  });

  it('Undo of a second log keeps the drink', async () => {
    const s = await servicesSignedIn();
    await s.collection.log({ drinkId, gtin: singleCan(s), seenAt: minuteAgo() });
    await renderPage(s);
    await press(/^Drinking this:/);
    await press(/^Undo: /);
    expect(s.collection.getSnapshot().entries.has(drinkId)).toBe(true);
    expect(s.collection.getSnapshot().history.get(drinkId)?.count).toBe(1);
  });

  it('asks the size inside the panel and holds until it is answered, then the plain thanks', async () => {
    jest.useFakeTimers();
    const s = await servicesSignedIn();
    await s.sizes.load();
    jest.spyOn(s.sizes, 'shouldAsk').mockReturnValue(true);
    mockParams.gtin = singleCan(s);
    await renderPage(s);
    await press(/^Drinking this:/);
    expect(screen.getByText('New to your collection')).toBeTruthy();
    expect(screen.getByText(/What size was it/)).toBeTruthy();
    await act(() => jest.advanceTimersByTime(timing.visibleMs * 5));
    expect(screen.getByLabelText(/^Undo: /)).toBeTruthy();
    await press(/^16 fluid ounces/);
    expect(screen.getByText("Thanks. We'll add the size once it's confirmed.")).toBeTruthy();
    await act(() => jest.advanceTimersByTime(timing.visibleMs));
    expect(screen.getByLabelText(/^Drinking this:/)).toBeTruthy();
  });

  it('Skip on the size question starts the countdown too', async () => {
    jest.useFakeTimers();
    const s = await servicesSignedIn();
    await s.sizes.load();
    jest.spyOn(s.sizes, 'shouldAsk').mockReturnValue(true);
    mockParams.gtin = singleCan(s);
    await renderPage(s);
    await press(/^Drinking this:/);
    await press(/^Skip the size question/);
    expect(screen.queryByText(/What size was it/)).toBeNull();
    await act(() => jest.advanceTimersByTime(timing.visibleMs));
    expect(screen.getByLabelText(/^Drinking this:/)).toBeTruthy();
  });

  it('leaving the page ends the confirmation, and Undo with it', async () => {
    const s = await servicesSignedIn();
    const page = await renderPage(s);
    await press(/^Drinking this:/);
    expect(logConfirmations.getSnapshot()?.drinkId).toBe(drinkId);
    await page.unmount();
    expect(logConfirmations.getSnapshot()).toBeNull();
  });

  it('shows a confirmation made while the page was covered (the sign-in return)', async () => {
    const s = await servicesSignedIn();
    await renderPage(s);
    const { clientLogId } = await s.collection.log({ drinkId, gtin: singleCan(s), seenAt: minuteAgo() });
    await act(() => logConfirmations.show({ drinkId, clientLogId, kind: 'added', askSizeFor: null }));
    expect(screen.getByText('New to your collection')).toBeTruthy();
  });

  it("never shows another drink's confirmation", async () => {
    const s = await servicesSignedIn();
    await renderPage(s);
    await act(() => logConfirmations.show({ drinkId: demoDrinkId(413), clientLogId: 'x', kind: 'added', askSizeFor: null }));
    expect(screen.getByLabelText(/^Drinking this:/)).toBeTruthy();
  });

  it('sends a guest to sign in instead of logging', async () => {
    const s = await servicesSignedIn();
    await s.auth.signOut();
    await s.collection.setUser(null);
    await renderPage(s);
    await press(/^Drinking this:/);
    expect(mockPush).toHaveBeenCalledWith(expect.objectContaining({ pathname: '/sign-in' }));
    expect(screen.queryByText(/New to your collection/)).toBeNull();
  });
});
