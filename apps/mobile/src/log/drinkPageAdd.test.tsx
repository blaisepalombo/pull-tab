/**
 * The drink page's "Drinking this" shows its toast whatever route opened the page (D-36).
 * On the phone, a search result opens the page inside the search modal, which covered a toast
 * drawn at the app's root; the toast now renders inside the page itself.
 */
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
import { ThemeProvider } from '../theme';
import { toasts } from '../ui/toastStore';

// Only what the toast uses: the real module needs native worklets.
jest.mock('react-native-reanimated', () => {
  const { View } = require('react-native');
  const fade = { duration: () => fade };
  return { __esModule: true, default: { View }, FadeIn: fade, FadeOut: fade, useReducedMotion: () => false };
});
jest.mock('expo-haptics', () => ({ impactAsync: jest.fn(), selectionAsync: jest.fn(), ImpactFeedbackStyle: { Light: 'light' } }));

const mockParams: { id: string; gtin?: string } = { id: '' };
const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => mockParams,
  useRouter: () => ({ push: mockPush, replace: jest.fn(), back: jest.fn() }),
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

afterEach(() => act(() => toasts.hide()));

describe("drink page: Drinking this (D-36)", () => {
  it('shows the toast inside the page when opened from a search result (no scanned barcode)', async () => {
    const s = await servicesSignedIn();
    mockParams.id = demoDrinkId(412);
    delete mockParams.gtin;
    await renderPage(s);
    await act(async () => {
      fireEvent.press(screen.getByLabelText(/^Drinking this:/));
    });
    expect(await screen.findByText(/^New to your collection · /)).toBeTruthy();
    expect(s.collection.getSnapshot().entries.has(demoDrinkId(412))).toBe(true);
  });

  it('says "Saved" on another log of a drink already collected', async () => {
    const s = await servicesSignedIn();
    mockParams.id = demoDrinkId(412);
    await renderPage(s);
    await act(async () => {
      fireEvent.press(screen.getByLabelText(/^Drinking this:/));
    });
    await act(async () => {
      fireEvent.press(screen.getByLabelText(/^Drinking this:/));
    });
    expect(await screen.findByText(/^Saved · /)).toBeTruthy();
  });

  it('sends a guest to sign in instead of logging', async () => {
    const s = await servicesSignedIn();
    await s.auth.signOut();
    await s.collection.setUser(null);
    mockParams.id = demoDrinkId(412);
    await renderPage(s);
    await act(async () => {
      fireEvent.press(screen.getByLabelText(/^Drinking this:/));
    });
    expect(mockPush).toHaveBeenCalledWith(expect.objectContaining({ pathname: '/sign-in' }));
    expect(screen.queryByText(/New to your collection/)).toBeNull();
  });
});
