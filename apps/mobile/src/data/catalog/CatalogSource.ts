import type { CatalogSyncResponse } from '@app/shared/types';

/**
 * Where catalog changes come from (D-11): the API (`GET /catalog/sync?since=`) or, in dev
 * and offline demos, the bundled seed.
 */
/** The stored cursor no longer exists on the server (the catalog was rebuilt): start over. */
export class ResyncRequired extends Error {}

export interface CatalogSource {
  /** Identifies the catalog in storage, so the seed and an API catalog never mix. */
  readonly key: string;
  sync(since: string | null): Promise<CatalogSyncResponse>;
}
