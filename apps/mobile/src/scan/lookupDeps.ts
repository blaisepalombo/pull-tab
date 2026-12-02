import type { BarcodeLookupResponse } from '@app/shared';
import type { Services } from '../data/services';
import type { ScanDeps } from './resolveScan';

/** A person is waiting on the answer: give up on the server well before the default timeout. */
export const LOOKUP_TIMEOUT_MS = 5000;

/**
 * What `resolveScan` needs, for a scan and for typed digits alike: the phone's catalog, then
 * `GET /barcodes/:code` (which also runs the live Open Food Facts lookup, D-37). No sign-in is
 * needed to look a barcode up; the offline demo build has no server, so only the catalog.
 */
export function barcodeLookupDeps(services: Pick<Services, 'api' | 'catalog' | 'catalogSource'>): ScanDeps {
  const { api, catalog } = services;
  if (!api) return { catalog: catalog.getSnapshot };
  return {
    catalog: catalog.getSnapshot,
    lookup: (code, format) =>
      api.request<BarcodeLookupResponse>('GET', `/barcodes/${encodeURIComponent(code)}`, {
        query: { format },
        timeoutMs: LOOKUP_TIMEOUT_MS,
      }),
    remember: (m) => catalog.remember(m.drink, m.variant),
    syncCatalog: () => catalog.syncAll(services.catalogSource),
  };
}
