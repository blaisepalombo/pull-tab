import type { CatalogSyncResponse } from '@app/shared/types';

/**
 * Where catalog changes come from (D-11). Milestone 3 uses the bundled demo seed;
 * the API client (`GET /catalog/sync?since=`) implements the same interface later.
 */
export interface CatalogSource {
  sync(since: string | null): Promise<CatalogSyncResponse>;
}
