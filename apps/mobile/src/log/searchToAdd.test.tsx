/**
 * Search to add (D-42): typed digits the phone doesn't have are looked up like a scan, a found
 * drink opens its page, and a barcode nobody has offers "Add this drink". A name with no results
 * asks for the barcode.
 */
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import type { BarcodeLookupResponse } from '@app/shared';
import { gtinCandidates, normalizeGtin, type Gtin14 } from '@app/shared/gtin';
import SearchScreen from '../../app/search';
import { NetworkFailure, type ApiClient } from '../data/api/ApiClient';
import { StubAuthService } from '../data/auth/StubAuthService';
import { memoryTokenStore } from '../data/auth/TokenStore';
import { CatalogStore } from '../data/catalog/CatalogStore';
import { PendingDrinksStore } from '../data/catalog/PendingDrinksStore';
import { SeedCatalogSource } from '../data/catalog/SeedCatalogSource';
import { CollectionStore } from '../data/collection/CollectionStore';
import { Connection } from '../data/connection';
import { demoCatalog, demoDrinkId } from '../data/seed/demoCatalog';
import { ServicesProvider, type Services } from '../data/services';
import { memoryStorage } from '../data/storage';
import { ReminderStore } from '../reminders/ReminderStore';
import { LOOKUP_TIMEOUT_MS } from '../scan/lookupDeps';
import { SizeAnswerStore } from '../scan/SizeAnswerStore';
import { searchTiming, ThemeProvider } from '../theme';

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
const mockParams: { code?: string } = {};
jest.mock('expo-router', () => ({ useRouter: () => mockRouter, useLocalSearchParams: () => mockParams }));

const UPC = '036000291452';
const UPC_GTIN = '00036000291452' as Gtin14;
const PAUSE = searchTiming.typedLookupPauseMs;

/** An 8-digit code valid both as EAN-8 and as UPC-E. */
function ambiguousCode(): string {
  for (let n = 0; n < 10_000_000; n++) {
    const c = String(n).padStart(8, '0');
    if (gtinCandidates(c).length === 2) return c;
  }
  throw new Error('none');
}

const miss = (gtin: string): BarcodeLookupResponse => ({ candidates: [gtin as Gtin14], matches: [] });

/** A match the server found: a demo drink under a new barcode. */
function hit(gtin: Gtin14, catalogNumber = 412): BarcodeLookupResponse {
  const drink = demoCatalog.drinks.find((d) => d.id === demoDrinkId(catalogNumber))!;
  const variant = { ...demoCatalog.variants.find((v) => v.drinkId === drink.id)!, gtin };
  return { candidates: [gtin], matches: [{ drink, variant }] };
}

async function makeServices(request: jest.Mock, signedIn = false): Promise<Services> {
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
  if (signedIn) await s.auth.signIn('google');
  return s;
}

async function open(s: Services) {
  await render(
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 375, height: 812 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
      <ThemeProvider>
        <ServicesProvider services={s}>
          <SearchScreen />
        </ServicesProvider>
      </ThemeProvider>
    </SafeAreaProvider>,
  );
}

const field = () => screen.getByLabelText(/Search by brand|Barcode digits/);
const type = (t: string) => act(() => fireEvent.changeText(field(), t));
const pause = (ms: number = PAUSE) =>
  act(async () => {
    jest.advanceTimersByTime(ms);
  });
const flush = () => act(async () => undefined);
const submit = () => act(async () => fireEvent(field(), 'submitEditing'));
const barcodeCalls = (request: jest.Mock) => request.mock.calls.filter(([, path]) => String(path).startsWith('/barcodes/'));

beforeEach(() => {
  jest.useFakeTimers();
  mockRouter.push.mockClear();
  delete mockParams.code;
});
afterEach(() => jest.useRealTimers());

describe('search: typed barcode digits', () => {
  it('sends nothing while typing, then one lookup after the pause, and offers Add for a miss', async () => {
    const request = jest.fn(async () => miss(UPC_GTIN));
    await open(await makeServices(request));
    for (let i = 1; i <= UPC.length; i++) await type(UPC.slice(0, i));
    expect(barcodeCalls(request)).toHaveLength(0);
    expect(screen.getByText('Looking it up…')).toBeTruthy();

    await pause();
    await flush();
    expect(barcodeCalls(request)).toEqual([['GET', `/barcodes/${UPC}`, { query: { format: 'upc_a' }, timeoutMs: LOOKUP_TIMEOUT_MS }]]);
    expect(screen.getByText('No drink has this barcode yet. You can add it.')).toBeTruthy();

    await act(() => fireEvent.press(screen.getByText('Add this drink')));
    expect(mockRouter.push).toHaveBeenCalledWith({ pathname: '/add-drink', params: { code: UPC, format: 'upc_a' } });
  });

  it('looks up at once on Search, and a second Search does not send it twice', async () => {
    let answer: (r: BarcodeLookupResponse) => void = () => undefined;
    const request = jest.fn(() => new Promise<BarcodeLookupResponse>((r) => (answer = r)));
    await open(await makeServices(request));
    await type(UPC);
    await submit();
    await submit();
    expect(barcodeCalls(request)).toHaveLength(1);
    await pause();
    expect(barcodeCalls(request)).toHaveLength(1);
    await act(async () => answer(miss(UPC_GTIN)));
    expect(screen.getByText('Add this drink')).toBeTruthy();
  });

  it('opens a drink the server found with its barcode, as a scan does, and only once', async () => {
    const request = jest.fn(async () => hit(UPC_GTIN));
    const s = await makeServices(request);
    await open(s);
    await type(UPC);
    await pause();
    await flush();
    expect(mockRouter.push).toHaveBeenCalledTimes(1);
    expect(mockRouter.push).toHaveBeenCalledWith({ pathname: '/drink/[id]', params: { id: demoDrinkId(412), gtin: UPC_GTIN } });
    // It's on the phone now, so it shows as a result, and coming back doesn't open it again.
    expect(s.catalog.getSnapshot().findByBarcode(UPC)?.drink.id).toBe(demoDrinkId(412));
    expect(screen.getByLabelText(/Halden/)).toBeTruthy();
    await pause();
    await flush();
    expect(mockRouter.push).toHaveBeenCalledTimes(1);
    expect(barcodeCalls(request)).toHaveLength(1);
  });

  it('still opens the page when the found drink lands on the phone before the answer does', async () => {
    // On a device, `remember` re-renders search (the drink is now a local hit) before `run` resumes.
    let answer: (r: BarcodeLookupResponse) => void = () => undefined;
    const request = jest.fn(() => new Promise<BarcodeLookupResponse>((r) => (answer = r)));
    const s = await makeServices(request);
    await open(s);
    await type(UPC);
    await submit();
    const { drink, variant } = hit(UPC_GTIN).matches[0]!;
    await act(async () => s.catalog.remember(drink, variant));
    expect(screen.getByLabelText(/Halden/)).toBeTruthy();
    await act(async () => answer(hit(UPC_GTIN)));
    expect(mockRouter.push).toHaveBeenCalledWith({ pathname: '/drink/[id]', params: { id: demoDrinkId(412), gtin: UPC_GTIN } });
  });

  it('a barcode result on the phone opens its page with that barcode (D-36)', async () => {
    await open(await makeServices(jest.fn()));
    const variant = demoCatalog.variants.find((v) => v.drinkId === demoDrinkId(412))!;
    await type(variant.gtin.slice(2));
    await act(() => fireEvent.press(screen.getByLabelText(/Halden/)));
    expect(mockRouter.push).toHaveBeenCalledWith({ pathname: '/drink/[id]', params: { id: demoDrinkId(412), gtin: variant.gtin } });
  });

  it('a name result opens its page without a barcode', async () => {
    await open(await makeServices(jest.fn()));
    await type('halden lime');
    await act(() => fireEvent.press(screen.getByLabelText(/Halden/)));
    expect(mockRouter.push).toHaveBeenCalledWith({ pathname: '/drink/[id]', params: { id: demoDrinkId(412) } });
  });

  it('does nothing after leaving search mid-lookup', async () => {
    let answer: (r: BarcodeLookupResponse) => void = () => undefined;
    const request = jest.fn(() => new Promise<BarcodeLookupResponse>((r) => (answer = r)));
    await open(await makeServices(request));
    await type(UPC);
    await submit();
    await act(async () => screen.unmount());
    await act(async () => answer(hit(UPC_GTIN)));
    expect(mockRouter.push).not.toHaveBeenCalled();
  });

  it('offers no add in the offline demo build, which has no server (D-37)', async () => {
    const s = await makeServices(jest.fn());
    await open({ ...s, api: null });
    await type(UPC);
    await submit();
    expect(screen.getByText(/Adding one needs a connection to Pull Tab/)).toBeTruthy();
    expect(screen.queryByText('Add this drink')).toBeNull();
  });

  it('keeps a found drink outside the region on screen, and Search opens it again', async () => {
    const outside = demoCatalog.drinks.find((d) => !d.regions.includes('US'))!;
    const request = jest.fn(async () => hit(UPC_GTIN, outside.catalogNumber));
    await open(await makeServices(request));
    await type(UPC);
    await submit();
    expect(mockRouter.push).toHaveBeenCalledTimes(1);
    expect(screen.getByText(outside.flavor)).toBeTruthy();
    await submit();
    expect(mockRouter.push).toHaveBeenCalledTimes(2);
    expect(barcodeCalls(request)).toHaveLength(1);
  });

  it('shows a drink already on the phone at once, with no request (D-11)', async () => {
    const request = jest.fn();
    await open(await makeServices(request));
    const variant = demoCatalog.variants.find((v) => v.drinkId === demoDrinkId(412))!;
    await type(variant.gtin.slice(2));
    await pause();
    await flush();
    expect(request).not.toHaveBeenCalled();
    expect(screen.getByLabelText(/Halden/)).toBeTruthy();
    expect(screen.queryByText('Looking it up…')).toBeNull();
  });

  it('says a wrong check digit is wrong on Search, without asking the server', async () => {
    const request = jest.fn();
    await open(await makeServices(request));
    await type('036000291453');
    // 12 digits may be the start of a 13-digit EAN: no "check the digits" while typing.
    expect(screen.queryByText(/Type every digit/)).toBeNull();
    await pause();
    expect(screen.getByText(/Type every digit/)).toBeTruthy();
    expect(screen.queryByText(/don't make a barcode/)).toBeNull();
    await act(async () => fireEvent.press(screen.getByText('Look it up')));
    expect(screen.getByText("These digits don't make a barcode. Check them against the can.")).toBeTruthy();
    expect(request).not.toHaveBeenCalled();
  });

  it('says a wrong 13-digit code is wrong after the pause', async () => {
    await open(await makeServices(jest.fn()));
    await type('0036000291453');
    await pause();
    expect(screen.getByText(/don't make a barcode/)).toBeTruthy();
  });

  it('never looks up 8 digits by itself, since they may be the start of 12; Look it up does', async () => {
    const code = ambiguousCode();
    const request = jest.fn(async () => miss(''));
    await open(await makeServices(request));
    await type(code);
    await pause(PAUSE * 5);
    await flush();
    expect(barcodeCalls(request)).toHaveLength(0);
    expect(screen.queryByText('Add this drink')).toBeNull();
    await act(async () => fireEvent.press(screen.getByText('Look it up')));
    expect(barcodeCalls(request)).toHaveLength(1);
    expect(screen.queryByText('Look it up')).toBeNull();
  });

  it('waits on a wrong 8-digit code while typing, and says so on Search', async () => {
    const request = jest.fn();
    await open(await makeServices(request));
    // Neither a valid EAN-8 nor a valid UPC-E.
    await type('03600029');
    expect(normalizeGtin('03600029').ok).toBe(false);
    await pause();
    expect(screen.getByText(/Type every digit/)).toBeTruthy();
    await submit();
    expect(screen.getByText(/don't make a barcode/)).toBeTruthy();
    expect(request).not.toHaveBeenCalled();
  });

  it('looks up and adds an 8-digit code valid both ways as UPC-E (D-42)', async () => {
    const code = ambiguousCode();
    const upcE = normalizeGtin(code, 'upc_e');
    const request = jest.fn(async () => miss(upcE.ok ? upcE.gtin : ''));
    await open(await makeServices(request));
    await type(code);
    await submit();
    expect(barcodeCalls(request)[0]).toEqual(['GET', `/barcodes/${code}`, expect.objectContaining({ query: { format: 'upc_e' } })]);
    await act(() => fireEvent.press(screen.getByText('Add this drink')));
    expect(mockRouter.push).toHaveBeenCalledWith({ pathname: '/add-drink', params: { code, format: 'upc_e' } });
  });

  it('offline: says so, keeps the digits, offers no add, and Try again asks again', async () => {
    const request = jest.fn(async () => {
      throw new NetworkFailure('offline');
    });
    await open(await makeServices(request));
    await type(UPC);
    await submit();
    expect(screen.getByText(/Couldn't reach Pull Tab/)).toBeTruthy();
    expect(screen.queryByText('Add this drink')).toBeNull();
    expect(field().props.value).toBe(UPC);
    await act(async () => fireEvent.press(screen.getByText('Try again')));
    expect(barcodeCalls(request)).toHaveLength(2);
  });

  it('server down: says so and offers Try again', async () => {
    const request = jest.fn(async () => {
      throw new NetworkFailure('500', true);
    });
    await open(await makeServices(request));
    await type(UPC);
    await submit();
    expect(screen.getByText("Pull Tab isn't responding right now. Try again in a moment.")).toBeTruthy();
    expect(screen.getByText('Try again')).toBeTruthy();
  });

  it('drops an answer for digits that are no longer in the field', async () => {
    let answer: (r: BarcodeLookupResponse) => void = () => undefined;
    const request = jest.fn(() => new Promise<BarcodeLookupResponse>((r) => (answer = r)));
    await open(await makeServices(request));
    await type(UPC);
    await submit();
    await type('halden');
    await act(async () => answer(hit(UPC_GTIN)));
    expect(mockRouter.push).not.toHaveBeenCalled();
    expect(screen.queryByText('Looking it up…')).toBeNull();
  });

  it("a barcode someone else added as pending reads as not found here and offers Add (the server joins it, D-37)", async () => {
    // /barcodes hides another person's pending drink: an empty answer.
    const request = jest.fn(async () => miss(UPC_GTIN));
    await open(await makeServices(request, true));
    await type(UPC);
    await submit();
    expect(screen.getByText('Add this drink')).toBeTruthy();
  });

  it('a guest can look up without signing in', async () => {
    const request = jest.fn(async () => miss(UPC_GTIN));
    await open(await makeServices(request, false));
    await type(UPC);
    await submit();
    expect(barcodeCalls(request)[0]![2]).not.toHaveProperty('auth');
  });
});

describe('search: "Not here? Add it"', () => {
  it('appears only for a name with no results', async () => {
    await open(await makeServices(jest.fn()));
    expect(screen.queryByText('Not here? Add it')).toBeNull();
    await type('halden');
    expect(screen.queryByText('Not here? Add it')).toBeNull();
    await type('kestrel cream soda');
    expect(screen.getByText('No drinks match. Check the spelling, or type the digits under the barcode.')).toBeTruthy();
    expect(screen.getByText('Not here? Add it')).toBeTruthy();
  });

  it('asks for the barcode, then looks it up and offers Add; "Search by name" restores the name', async () => {
    const request = jest.fn(async () => miss(UPC_GTIN));
    await open(await makeServices(request));
    await type('kestrel cream soda');
    await act(() => fireEvent.press(screen.getByText('Not here? Add it')));
    expect(screen.getByText('Add a drink')).toBeTruthy();
    expect(screen.getByText('The digits are printed under the barcode.')).toBeTruthy();
    expect(field().props.keyboardType).toBe('number-pad');
    expect(field().props.value).toBe('');

    await type('0 36000 29145 2x');
    expect(field().props.value).toBe('0 36000 29145 2');
    await pause();
    await flush();
    expect(barcodeCalls(request)).toHaveLength(1);
    await act(() => fireEvent.press(screen.getByText('Add this drink')));
    expect(mockRouter.push).toHaveBeenCalledWith({ pathname: '/add-drink', params: { code: UPC, format: 'upc_a' } });

    await act(() => fireEvent.press(screen.getByText('Search by name')));
    expect(field().props.value).toBe('kestrel cream soda');
    expect(screen.getByText('Not here? Add it')).toBeTruthy();

    // Back again: the digits are still there.
    await act(() => fireEvent.press(screen.getByText('Not here? Add it')));
    expect(field().props.value).toBe('0 36000 29145 2');
  });

  it('has the scanned code ready when opened from "Not in the catalog"', async () => {
    mockParams.code = UPC;
    await open(await makeServices(jest.fn(async () => miss(UPC_GTIN))));
    expect(field().props.value).toBe('');
    await type('kestrel cream soda');
    await act(() => fireEvent.press(screen.getByText('Not here? Add it')));
    expect(field().props.value).toBe(UPC);
  });
});
