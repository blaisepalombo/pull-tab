/**
 * Quick-add (#14, D-37): the "Add this drink" form sends the drink, logs it at once as a pending
 * drink with the usual confirmation and Undo (D-41), and the drink's page and card say "Pending review".
 */
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import type { NewDrinkResponse, PendingDrink } from '@app/shared';
import type { Gtin14 } from '@app/shared/gtin';
import AddDrinkScreen from '../../app/add-drink';
import DrinkScreen from '../../app/drink/[id]';
import { ApiFailure, NetworkFailure, type ApiClient } from '../data/api/ApiClient';
import { StubAuthService } from '../data/auth/StubAuthService';
import { memoryTokenStore } from '../data/auth/TokenStore';
import { CatalogStore } from '../data/catalog/CatalogStore';
import { PendingDrinksStore } from '../data/catalog/PendingDrinksStore';
import { SeedCatalogSource } from '../data/catalog/SeedCatalogSource';
import { CollectionStore } from '../data/collection/CollectionStore';
import { Connection } from '../data/connection';
import { ServicesProvider, type Services } from '../data/services';
import { memoryStorage } from '../data/storage';
import { SpecimenCard } from '../drink/SpecimenCard';
import { ReminderStore } from '../reminders/ReminderStore';
import { SizeAnswerStore } from '../scan/SizeAnswerStore';
import { ThemeProvider } from '../theme';
import { logConfirmations } from '../log/logConfirmation';

jest.mock('react-native-reanimated', () => {
  const { View } = require('react-native');
  const fade = { duration: () => fade };
  return { __esModule: true, default: { View }, FadeIn: fade, FadeOut: fade, useReducedMotion: () => false };
});
jest.mock('expo-haptics', () => ({ impactAsync: jest.fn(), selectionAsync: jest.fn(), ImpactFeedbackStyle: { Light: 'light' } }));
jest.mock('expo-crypto', () => ({ randomUUID: () => 'client-log-1' }));
jest.mock('./frontPhoto', () => ({ takeFrontPhoto: jest.fn(async () => null) }));

const mockParams: Record<string, string> = {};
const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), dismissAll: jest.fn(), canDismiss: () => true, canGoBack: () => true };
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => mockParams,
  // The page counts as focused while mounted, as it is on screen in these tests.
  useFocusEffect: (effect: () => void | (() => void)) => require('react').useEffect(effect, [effect]),
  useRouter: () => mockRouter,
}));

const CODE = '00012345678905';
const NOW = '2026-11-28T12:00:00.000Z';

const pendingDrink: PendingDrink = {
  brand: { id: 'brand-new', name: 'Kestrel Fizz', slug: 'kestrel-fizz', country: null, updatedAt: NOW },
  drink: {
    id: 'drink-new',
    catalogNumber: 10001,
    brandId: 'brand-new',
    line: null,
    flavor: 'Cream Soda',
    sugarFree: false,
    limitedEdition: false,
    regions: ['US'],
    status: 'pending',
    colors: { primary: '#334455', secondary: '#ddeeff', accent: '#aa5500' },
    image: null,
    firstLoggedBy: null,
    photoCredit: null,
    source: 'user',
    updatedAt: NOW,
  },
  variants: [{ gtin: CODE as Gtin14, drinkId: 'drink-new', sizeMl: 473, packCount: 1, country: null, caffeineMg: null, sugarG: null, updatedAt: NOW }],
};

function response(): NewDrinkResponse {
  return {
    drink: pendingDrink.drink,
    brand: pendingDrink.brand,
    variant: pendingDrink.variants[0]!,
    merged: false,
    log: {
      entry: { drinkId: 'drink-new', firstLoggedAt: NOW, firstVariantGtin: CODE as Gtin14, averageRating: null, lastLog: null, updatedAt: NOW },
      sighting: { id: 's1', drinkId: 'drink-new', gtin: CODE as Gtin14, seenAt: NOW, geohash5: null },
      addedToCollection: true,
      newBadges: [],
    } as unknown as NewDrinkResponse['log'],
  };
}

async function makeServices(request: jest.Mock, signedIn = true): Promise<Services> {
  const storage = memoryStorage();
  const catalogSource = new SeedCatalogSource();
  const catalog = new CatalogStore(storage);
  await catalog.syncAll(catalogSource);
  const s: Services = {
    mode: 'api',
    catalog,
    catalogSource,
    collection: new CollectionStore(storage, () => 'log-x'),
    auth: new StubAuthService(memoryTokenStore(), ['google']),
    sync: null,
    connection: new Connection(),
    api: { request } as unknown as ApiClient,
    sizes: new SizeAnswerStore(storage),
    reminders: new ReminderStore(storage, null),
    pending: new PendingDrinksStore(storage),
  };
  s.pending.subscribe(() => s.catalog.setPending(s.pending.getSnapshot()));
  if (signedIn) {
    await s.auth.signIn('google');
    const userId = s.auth.getSnapshot()!.user.id;
    await s.collection.setUser(userId);
    await s.pending.setUser(userId);
  }
  return s;
}

async function renderWith(s: Services, screenEl: React.ReactElement) {
  return await render(
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 375, height: 812 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
      <ThemeProvider>
        <ServicesProvider services={s}>{screenEl}</ServicesProvider>
      </ThemeProvider>
    </SafeAreaProvider>,
  );
}

async function fillForm() {
  await fireEvent.changeText(screen.getByLabelText('Brand'), 'Kestrel Fizz');
  await fireEvent.changeText(screen.getByLabelText('Flavor'), ' Cream Soda ');
  await fireEvent.press(screen.getByLabelText('16 fluid ounces'));
}

beforeEach(() => {
  for (const k of Object.keys(mockParams)) delete mockParams[k];
  mockParams.code = CODE;
  jest.clearAllMocks();
});
afterEach(() => act(() => logConfirmations.clear()));

describe('Add this drink form', () => {
  it('stays disabled until it has a brand and a flavor', async () => {
    const s = await makeServices(jest.fn());
    await renderWith(s, <AddDrinkScreen />);
    const submit = screen.getByRole('button', { name: /Add to my collection/ });
    expect(submit).toBeDisabled();
    await fireEvent.changeText(screen.getByLabelText('Brand'), 'Kestrel Fizz');
    expect(submit).toBeDisabled();
    await fireEvent.changeText(screen.getByLabelText('Flavor'), 'Cream Soda');
    expect(screen.getByRole('button', { name: /Add to my collection/ })).toBeEnabled();
  });

  it('sends the drink, logs it as pending, confirms it and opens its page', async () => {
    const request = jest.fn(async () => response());
    const s = await makeServices(request);
    await renderWith(s, <AddDrinkScreen />);
    await fillForm();
    await act(async () => {
      await fireEvent.press(screen.getByRole('button', { name: /Add to my collection/ }));
    });

    expect(request).toHaveBeenCalledWith('POST', '/submissions/new-drink', {
      auth: true,
      body: expect.objectContaining({ clientLogId: 'client-log-1', barcode: CODE, brandName: 'Kestrel Fizz', flavor: 'Cream Soda', sizeMl: 473, sugarFree: false }),
    });
    expect(s.pending.getSnapshot().map((p) => p.drink.id)).toEqual(['drink-new']);
    expect(s.catalog.getSnapshot().drink('drink-new')?.status).toBe('pending');
    expect(s.collection.getSnapshot().entries.has('drink-new')).toBe(true);
    expect(logConfirmations.getSnapshot()).toMatchObject({ drinkId: 'drink-new', clientLogId: 'client-log-1', kind: 'added', askSizeFor: null });
    expect(mockRouter.dismissAll).toHaveBeenCalled();
    expect(mockRouter.push).toHaveBeenCalledWith({ pathname: '/drink/[id]', params: { id: 'drink-new' } });
  });

  it('sends a picked brand by id, and "Not sure" as no size', async () => {
    const request = jest.fn(async () => response());
    const s = await makeServices(request);
    const brand = s.catalog.getSnapshot().brands[0]!;
    await renderWith(s, <AddDrinkScreen />);
    await fireEvent.changeText(screen.getByLabelText('Brand'), brand.name.slice(0, 3));
    await fireEvent.press(screen.getAllByLabelText(`Use ${brand.name}`)[0]!);
    await fireEvent.changeText(screen.getByLabelText('Flavor'), 'Cream Soda');
    await act(async () => {
      await fireEvent.press(screen.getByRole('button', { name: /Add to my collection/ }));
    });
    const body = (request.mock.calls[0] as unknown as [string, string, { body: Record<string, unknown> }])[2].body;
    expect(body.brandId).toBe(brand.id);
    expect(body.brandName).toBeUndefined();
    expect(body.sizeMl).toBeNull();
  });

  it('says so when offline, and keeps the form', async () => {
    const s = await makeServices(jest.fn(async () => Promise.reject(new NetworkFailure('down'))));
    await renderWith(s, <AddDrinkScreen />);
    await fillForm();
    await act(async () => {
      await fireEvent.press(screen.getByRole('button', { name: /Add to my collection/ }));
    });
    expect(screen.getByText(/Check your connection/)).toBeTruthy();
    expect(screen.getByLabelText('Flavor').props.value).toBe(' Cream Soda ');
    expect(s.pending.getSnapshot()).toHaveLength(0);
    expect(mockRouter.push).not.toHaveBeenCalled();
  });

  it('says to scan again when the barcode joined the catalog meanwhile', async () => {
    const s = await makeServices(jest.fn(async () => Promise.reject(new ApiFailure(409, 'barcode_in_catalog', 'in catalog'))));
    await renderWith(s, <AddDrinkScreen />);
    await fillForm();
    await act(async () => {
      await fireEvent.press(screen.getByRole('button', { name: /Add to my collection/ }));
    });
    expect(screen.getByText(/Scan it or search for it/)).toBeTruthy();
  });

  it('sends a guest to sign in without calling the server', async () => {
    const request = jest.fn();
    const s = await makeServices(request, false);
    await renderWith(s, <AddDrinkScreen />);
    await fillForm();
    await act(async () => {
      await fireEvent.press(screen.getByRole('button', { name: /Sign in to add it/ }));
    });
    expect(mockRouter.push).toHaveBeenCalledWith({ pathname: '/sign-in', params: { addingDrink: '1' } });
    expect(request).not.toHaveBeenCalled();
  });

  it('finishes the add on its own once the guest signs in', async () => {
    const request = jest.fn(async () => response());
    const s = await makeServices(request, false);
    await renderWith(s, <AddDrinkScreen />);
    await fillForm();
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: /Sign in to add it/ }));
    });
    await act(async () => {
      await s.auth.signIn('google');
      await s.collection.setUser(s.auth.getSnapshot()!.user.id);
      await s.pending.setUser(s.auth.getSnapshot()!.user.id);
    });
    expect(request).toHaveBeenCalledTimes(1);
    expect(mockRouter.push).toHaveBeenLastCalledWith({ pathname: '/drink/[id]', params: { id: 'drink-new' } });
  });

  it('sends once for a double tap, and the scanned format with the barcode', async () => {
    mockParams.code = '12345670';
    mockParams.format = 'ean8';
    let answer: (r: NewDrinkResponse) => void = () => undefined;
    const request = jest.fn(() => new Promise<NewDrinkResponse>((resolve) => (answer = resolve)));
    const s = await makeServices(request);
    await renderWith(s, <AddDrinkScreen />);
    await fillForm();
    await act(async () => {
      const button = screen.getByRole('button', { name: /Add to my collection/ });
      fireEvent.press(button);
      fireEvent.press(button);
    });
    await act(async () => answer(response()));
    expect(request).toHaveBeenCalledTimes(1);
    const body = (request.mock.calls[0] as unknown as [string, string, { body: Record<string, unknown> }])[2].body;
    expect(body).toMatchObject({ barcode: '12345670', format: 'ean8' });
  });

  it("says when you joined someone else's pending drink", async () => {
    const s = await makeServices(jest.fn(async () => ({ ...response(), merged: true })));
    await renderWith(s, <AddDrinkScreen />);
    await fillForm();
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: /Add to my collection/ }));
    });
    expect(logConfirmations.getSnapshot()?.kind).toBe('joined');
  });
});

describe('caffeine and sugar from the can', () => {
  it('sends them as numbers, blank as null', async () => {
    const request = jest.fn(async () => response());
    const s = await makeServices(request);
    await renderWith(s, <AddDrinkScreen />);
    await fillForm();
    await fireEvent.changeText(screen.getByLabelText('Caffeine in milligrams'), '160');
    await act(async () => {
      fireEvent.press(screen.getByRole('button', { name: /Add to my collection/ }));
    });
    const body = (request.mock.calls[0] as unknown as [string, string, { body: Record<string, unknown> }])[2].body;
    expect(body).toMatchObject({ caffeineMg: 160, sugarG: null });
  });

  it('keeps sugar-free and a sugar amount from contradicting each other', async () => {
    const s = await makeServices(jest.fn());
    await renderWith(s, <AddDrinkScreen />);
    const toggle = () => screen.getByRole('switch', { name: 'Sugar-free' });
    await fireEvent.press(toggle());
    expect(toggle().props.accessibilityState.checked).toBe(true);
    // Sugar above 0 turns sugar-free off.
    await fireEvent.changeText(screen.getByLabelText('Sugar in grams'), '27');
    expect(toggle().props.accessibilityState.checked).toBe(false);
    // Turning sugar-free on clears the amount.
    await fireEvent.press(toggle());
    expect(toggle().props.accessibilityState.checked).toBe(true);
    expect(screen.getByLabelText('Sugar in grams').props.value).toBe('');
    // Turning it off again gives the amount back.
    await fireEvent.press(toggle());
    expect(screen.getByLabelText('Sugar in grams').props.value).toBe('27');
    // An amount that isn't a number is cleared too, so the switch and the box never disagree.
    await fireEvent.changeText(screen.getByLabelText('Sugar in grams'), 'abc');
    await fireEvent.press(toggle());
    expect(screen.getByLabelText('Sugar in grams').props.value).toBe('');
  });

  it('holds the button and says why for an implausible amount', async () => {
    const s = await makeServices(jest.fn());
    await renderWith(s, <AddDrinkScreen />);
    await fillForm();
    await fireEvent.changeText(screen.getByLabelText('Caffeine in milligrams'), '900');
    expect(screen.getByRole('button', { name: /Add to my collection/ })).toBeDisabled();
    expect(screen.getByText('Caffeine is a number from 0 to 500 mg.')).toBeTruthy();
  });
});

describe('Undo of a quick-add (D-41)', () => {
  it('removes your pending drink from the phone, queues the removal and leaves its page', async () => {
    const request = jest.fn(async () => response());
    const s = await makeServices(request);
    await renderWith(s, <AddDrinkScreen />);
    await fillForm();
    await act(async () => {
      await fireEvent.press(screen.getByRole('button', { name: /Add to my collection/ }));
    });
    mockParams.id = 'drink-new';
    await renderWith(s, <DrinkScreen />);
    expect(screen.getByText('New to your collection')).toBeTruthy();
    await act(async () => {
      fireEvent.press(screen.getByLabelText(/^Undo: Kestrel Fizz Cream Soda/));
    });
    expect(s.collection.getSnapshot().entries.has('drink-new')).toBe(false);
    expect(s.collection.deletions()).toEqual([{ clientLogId: 'client-log-1', drinkId: 'drink-new' }]);
    expect(s.pending.getSnapshot()).toEqual([]);
    expect(s.catalog.getSnapshot().drink('drink-new')).toBeUndefined();
    expect(mockRouter.back).toHaveBeenCalled();
  });
});

describe('pending drink display', () => {
  it('shows "Pending review" on the drink page, without brand progress', async () => {
    const s = await makeServices(jest.fn());
    await s.pending.add(s.auth.getSnapshot()!.user.id, pendingDrink, null);
    mockParams.id = 'drink-new';
    await renderWith(s, <DrinkScreen />);
    expect(screen.getByText('Pending review')).toBeTruthy();
    expect(screen.getByText('Cream Soda')).toBeTruthy();
    expect(screen.queryByText(/Kestrel Fizz · /)).toBeNull();
  });

  it('marks the collection card "Pending" in place of its number', async () => {
    const s = await makeServices(jest.fn());
    await renderWith(s, <SpecimenCard drink={pendingDrink.drink} brandName="Kestrel Fizz" logged width={120} onPress={() => undefined} />);
    expect(screen.getByText('Pending')).toBeTruthy();
    expect(screen.getByLabelText(/^pending review, Kestrel Fizz Cream Soda/)).toBeTruthy();
  });
});
