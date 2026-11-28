import { gtinCandidates, normalizeGtin, type Gtin14 } from '@app/shared/gtin';
import type { BarcodeLookupResponse } from '@app/shared';
import type { Drink, Variant } from '@app/shared/types';
import { ApiClient, NetworkFailure } from '../data/api/ApiClient';
import { fakeFetch } from '../data/api/fakeFetch';
import { CatalogStore, CatalogView } from '../data/catalog/CatalogStore';
import { memoryStorage } from '../data/storage';
import { resolveScan, type ScanDeps } from './resolveScan';
import { LEFT_VIEW_MS, ScanGate } from './ScanGate';
import { scannerFormat } from './scannerFormat';
import { SIZE_CHOICES, SizeAnswerStore } from './SizeAnswerStore';

/** An 8-digit code valid both as EAN-8 and as UPC-E, so it has two readings. */
function ambiguousCode(): string {
  for (let n = 0; n < 10_000_000; n++) {
    const c = String(n).padStart(8, '0');
    if (gtinCandidates(c).length === 2) return c;
  }
  throw new Error('no ambiguous code found');
}

const drink = (id: string): Drink => ({ id }) as Drink;
const variant = (gtin: Gtin14, drinkId: string, packCount = 1): Variant => ({ gtin, drinkId, packCount, sizeMl: null }) as Variant;

function catalogOf(variants: Variant[]): CatalogView {
  const drinks = new Map(variants.map((v) => [v.drinkId, drink(v.drinkId)]));
  return new CatalogView(new Map(), drinks, new Map(variants.map((v) => [v.gtin, v])), true);
}

const UPC = '036000291452';
const UPC_GTIN = (normalizeGtin(UPC) as { gtin: Gtin14 }).gtin;

describe('scannerFormat', () => {
  it.each([
    ['ean13', 'ean13'],
    ['EAN13', 'ean13'],
    ['upc_a', 'upc_a'],
    ['upc_e', 'upc_e'],
    ['ean8', 'ean8'],
    ['itf14', 'itf14'],
    ['org.gs1.ean-13', 'ean13'],
    ['qr', null],
    ['code128', null],
  ])('%s → %s', (type, format) => {
    expect(scannerFormat(type)).toBe(format);
  });
});

describe('ScanGate', () => {
  it('handles one scan at a time', () => {
    const gate = new ScanGate();
    const t = gate.accept(UPC, 0);
    expect(t).not.toBeNull();
    expect(gate.accept('other', 10)).toBeNull();
    gate.done(t!, 500);
    expect(gate.accept('other', 600)).not.toBeNull();
  });

  it('logs a can held in view once, however long it stays there', () => {
    const gate = new ScanGate();
    let accepted = 0;
    // The camera reports the code about every 100 ms for 20 s; each handled scan takes 300 ms.
    let pending: { ticket: number; finishAt: number } | null = null;
    for (let now = 0; now <= 20_000; now += 100) {
      if (pending && now >= pending.finishAt) {
        gate.done(pending.ticket, now);
        pending = null;
      }
      const t = gate.accept(UPC, now);
      if (t !== null) {
        accepted++;
        pending = { ticket: t, finishAt: now + 300 };
      }
    }
    expect(accepted).toBe(1);
  });

  it('takes the same can again once it has left the view', () => {
    const gate = new ScanGate();
    gate.done(gate.accept(UPC, 0)!, 300);
    expect(gate.accept(UPC, 300 + LEFT_VIEW_MS - 1)).toBeNull();
    // That report renewed it; now nothing for a while.
    expect(gate.accept(UPC, 300 + 2 * LEFT_VIEW_MS)).not.toBeNull();
  });

  it('does not re-read a can still in view when the tab comes back', () => {
    const gate = new ScanGate();
    gate.done(gate.accept(UPC, 0)!, 300);
    gate.suspend();
    // Away on the unknown or sign-in screen for 10 s, then back with the can still in view.
    gate.resume(10_300);
    expect(gate.accept(UPC, 10_400)).toBeNull();
    expect(gate.accept('another', 10_500)).not.toBeNull();
  });

  it('voids a scan still running when the tab loses focus, so it cannot reopen the gate under a new one', () => {
    const gate = new ScanGate();
    const old = gate.accept(UPC, 0)!;
    gate.suspend();
    expect(gate.isCurrent(old)).toBe(false);
    const fresh = gate.accept('another', 1)!;
    gate.done(old, 2); // the old scan finishes late
    expect(gate.accept('third', 3)).toBeNull(); // still busy with the fresh one
    expect(gate.isCurrent(fresh)).toBe(true);
    gate.done(fresh, 4);
    expect(gate.accept('third', 5)).not.toBeNull();
  });
});

describe('resolveScan', () => {
  const deps = (catalog: CatalogView, extra: Partial<ScanDeps> = {}): ScanDeps => ({ catalog: () => catalog, ...extra });

  it('finds a can on the phone without asking the server (D-11)', async () => {
    const lookup = jest.fn();
    const result = await resolveScan(deps(catalogOf([variant(UPC_GTIN, 'd1')]), { lookup }), UPC, 'upc_a');
    expect(result).toEqual({ kind: 'found', drinkId: 'd1', gtin: UPC_GTIN });
    expect(lookup).not.toHaveBeenCalled();
  });

  it('reads a UPC-A reported as EAN-13 with a leading zero (iOS)', async () => {
    const result = await resolveScan(deps(catalogOf([variant(UPC_GTIN, 'd1')])), `0${UPC}`, 'ean13');
    expect(result).toMatchObject({ kind: 'found', drinkId: 'd1' });
  });

  it('maps a multipack barcode to its drink, keeping the pack barcode (D-02)', async () => {
    const result = await resolveScan(deps(catalogOf([variant(UPC_GTIN, 'single-drink', 4)])), UPC, 'upc_a');
    expect(result).toEqual({ kind: 'found', drinkId: 'single-drink', gtin: UPC_GTIN });
  });

  it('tries both readings of an 8-digit code with no format', async () => {
    const code = ambiguousCode();
    const [, upcE] = gtinCandidates(code);
    const result = await resolveScan(deps(catalogOf([variant(upcE!, 'd1')])), code, undefined);
    expect(result).toEqual({ kind: 'found', drinkId: 'd1', gtin: upcE });
  });

  it('asks the server when the phone does not have it, keeps the drink, and syncs in the background', async () => {
    const syncCatalog = jest.fn(async () => undefined);
    const remember = jest.fn();
    const response: BarcodeLookupResponse = { candidates: [UPC_GTIN], matches: [{ drink: drink('d9'), variant: variant(UPC_GTIN, 'd9') }] };
    const lookup = jest.fn(async () => response);
    const result = await resolveScan(deps(catalogOf([]), { lookup, syncCatalog, remember }), UPC, 'upc_a');
    expect(result).toEqual({ kind: 'found', drinkId: 'd9', gtin: UPC_GTIN });
    expect(remember).toHaveBeenCalledWith(response.matches[0]);
    expect(lookup).toHaveBeenCalledWith(UPC, 'upc_a');
    expect(syncCatalog).toHaveBeenCalled();
  });

  it('reports an unknown barcode', async () => {
    const lookup = async (): Promise<BarcodeLookupResponse> => ({ candidates: [UPC_GTIN], matches: [] });
    expect(await resolveScan(deps(catalogOf([]), { lookup }), UPC, 'upc_a')).toEqual({ kind: 'unknown', gtin: UPC_GTIN });
  });

  it('reports unknown in the offline demo build, which has no server', async () => {
    expect(await resolveScan(deps(catalogOf([])), UPC, 'upc_a')).toEqual({ kind: 'unknown', gtin: UPC_GTIN });
  });

  it('says offline, not unknown, when the server cannot be reached', async () => {
    const lookup = async (): Promise<BarcodeLookupResponse> => {
      throw new NetworkFailure('offline');
    };
    expect(await resolveScan(deps(catalogOf([]), { lookup }), UPC, 'upc_a')).toEqual({ kind: 'offline', gtin: UPC_GTIN });
  });

  it('still finds the drink when the background sync fails (weak signal)', async () => {
    const response: BarcodeLookupResponse = { candidates: [UPC_GTIN], matches: [{ drink: drink('d9'), variant: variant(UPC_GTIN, 'd9') }] };
    const syncCatalog = async () => {
      throw new NetworkFailure('offline');
    };
    expect(await resolveScan(deps(catalogOf([]), { lookup: async () => response, syncCatalog }), UPC, 'upc_a')).toMatchObject({ kind: 'found' });
  });

  it('says the server is failing, not offline, on a 5xx', async () => {
    const lookup = async (): Promise<BarcodeLookupResponse> => {
      throw new NetworkFailure('Server error 503', true);
    };
    expect(await resolveScan(deps(catalogOf([]), { lookup }), UPC, 'upc_a')).toEqual({ kind: 'serverDown', gtin: UPC_GTIN });
  });

  it('reports an 8-digit code whose two readings are two drinks', async () => {
    const code = ambiguousCode();
    const [a, b] = gtinCandidates(code);
    const lookup = async (): Promise<BarcodeLookupResponse> => ({
      candidates: [a!, b!],
      matches: [
        { drink: drink('d1'), variant: variant(a!, 'd1') },
        { drink: drink('d2'), variant: variant(b!, 'd2') },
      ],
    });
    expect(await resolveScan(deps(catalogOf([]), { lookup }), code, undefined)).toEqual({ kind: 'ambiguous' });
  });

  it.each(['123', '036000291453', ''])('rejects %j as not a retail barcode', async (raw) => {
    const lookup = jest.fn();
    expect(await resolveScan(deps(catalogOf([]), { lookup }), raw, undefined)).toEqual({ kind: 'invalid' });
    expect(lookup).not.toHaveBeenCalled();
  });
});

describe('CatalogStore.remember', () => {
  it('makes a drink the server found loggable right away, in memory only', async () => {
    const storage = memoryStorage();
    const store = new CatalogStore(storage);
    store.remember(drink('d9'), variant(UPC_GTIN, 'd9'));
    expect(store.getSnapshot().findByBarcode(UPC, 'upc_a')?.drink.id).toBe('d9');
    expect(store.getSnapshot().variantsFor('d9')).toHaveLength(1);
    expect(await storage.get('catalog:v2')).toBeNull();
  });

  it('ignores a variant of another drink', () => {
    const store = new CatalogStore(memoryStorage());
    store.remember(drink('d9'), variant(UPC_GTIN, 'other'));
    expect(store.getSnapshot().findByBarcode(UPC, 'upc_a')).toBeUndefined();
  });
});

describe('SizeAnswerStore', () => {
  const G = UPC_GTIN;

  it('offers the owner sizes in fl oz, stored as ml', () => {
    expect(SIZE_CHOICES.map((c) => c.oz)).toEqual([8.4, 12, 15.5, 16, 19.2, 24]);
    expect(SIZE_CHOICES.find((c) => c.oz === 12)?.ml).toBe(355);
    expect(SIZE_CHOICES.find((c) => c.oz === 16)?.ml).toBe(473);
  });

  it('asks only about a barcode with no size, and only once: being shown counts', async () => {
    const store = new SizeAnswerStore(memoryStorage());
    await store.load();
    expect(store.shouldAsk(G, 355)).toBe(false);
    expect(store.shouldAsk(G, null)).toBe(true);
    await store.markAsked(G);
    expect(store.shouldAsk(G, null)).toBe(false);
    expect(store.pending()).toEqual([]);
  });

  it('never asks again after an answer', async () => {
    const store = new SizeAnswerStore(memoryStorage());
    await store.load();
    await store.answer(G, 355, 'u1');
    expect(store.shouldAsk(G, null)).toBe(false);
  });

  it('never asks before its saved answers are loaded', () => {
    expect(new SizeAnswerStore(memoryStorage()).shouldAsk(G, null)).toBe(false);
  });

  it('remembers what was asked across restarts', async () => {
    const storage = memoryStorage();
    const first = new SizeAnswerStore(storage);
    await first.load();
    await first.answer(G, 473, 'u1');
    const again = new SizeAnswerStore(storage);
    await again.load();
    expect(again.shouldAsk(G, null)).toBe(false);
    expect(again.pending()).toEqual([{ gtin: G, sizeMl: 473, userId: 'u1' }]);
  });

  it('drops a corrupt save', async () => {
    const storage = memoryStorage({ 'sizeAnswers:v1': '{not json' });
    const store = new SizeAnswerStore(storage);
    await store.load();
    expect(store.shouldAsk(G, null)).toBe(true);
    expect(await storage.get('sizeAnswers:v1')).toBeNull();
  });

  function apiWith(status: number, body: unknown = {}) {
    const f = fakeFetch({ 'POST /suggestions/size': () => ({ status, body }) });
    const api = new ApiClient('http://api.test', f.fetch);
    api.useTokens({ accessToken: async () => 'token', refresh: async () => 'token' });
    return { api, calls: f.calls };
  }

  it('sends an answer as a size suggestion and clears it', async () => {
    const store = new SizeAnswerStore(memoryStorage());
    await store.load();
    await store.answer(G, 355, 'u1');
    const { api, calls } = apiWith(201, { gtin: G, sizeMl: 355, status: 'pending' });
    await store.flush(api, 'u1');
    expect(calls).toHaveLength(1);
    expect(calls[0]?.body).toEqual({ barcode: G, format: 'gtin14', sizeMl: 355 });
    expect(calls[0]?.auth).toBe('token');
    expect(store.pending()).toEqual([]);
  });

  it('keeps an answer queued while the server is down', async () => {
    const store = new SizeAnswerStore(memoryStorage());
    await store.load();
    await store.answer(G, 355, 'u1');
    await store.flush(apiWith(500, { error: { code: 'internal', message: 'x' } }).api, 'u1');
    expect(store.pending()).toHaveLength(1);
  });

  it('drops an answer the server will never accept', async () => {
    const store = new SizeAnswerStore(memoryStorage());
    await store.load();
    await store.answer(G, 355, 'u1');
    await store.flush(apiWith(404, { error: { code: 'unknown_barcode', message: 'x' } }).api, 'u1');
    expect(store.pending()).toEqual([]);
  });

  it('sends only the signed-in user answers; another user waits for theirs', async () => {
    const store = new SizeAnswerStore(memoryStorage());
    await store.load();
    await store.answer(G, 355, 'someone-else');
    const { api, calls } = apiWith(201, {});
    await store.flush(api, 'u1');
    expect(calls).toHaveLength(0);
    expect(store.pending()).toHaveLength(1);
    await store.flush(api, 'someone-else');
    expect(calls).toHaveLength(1);
    expect(store.pending()).toEqual([]);
  });

  it('also sends an answer added while a send is running', async () => {
    const store = new SizeAnswerStore(memoryStorage());
    await store.load();
    await store.answer(G, 355, 'u1');
    const other = '00012000220920' as Gtin14;
    let added = false;
    const f = fakeFetch({
      'POST /suggestions/size': () => {
        if (!added) {
          added = true;
          void store.answer(other, 473, 'u1');
        }
        return { status: 201, body: {} };
      },
    });
    const api = new ApiClient('http://api.test', f.fetch);
    api.useTokens({ accessToken: async () => 'token', refresh: async () => 'token' });
    await store.flush(api, 'u1');
    expect(f.calls.map((c) => (c.body as { barcode: string }).barcode)).toEqual([G, other]);
    expect(store.pending()).toEqual([]);
  });
});
