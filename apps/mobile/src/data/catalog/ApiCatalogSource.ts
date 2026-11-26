import type { CatalogSyncResponse } from '@app/shared/types';
import { ApiFailure, type ApiClient } from '../api/ApiClient';
import { ResyncRequired, type CatalogSource } from './CatalogSource';

/** Page size: the server allows up to 1000; 500 keeps each response small on a weak signal. */
const PAGE_SIZE = 500;

/** `GET /catalog/sync?since=` (D-11, D-22). No auth: the catalog is public. */
export class ApiCatalogSource implements CatalogSource {
  constructor(private readonly api: ApiClient) {}

  /** Distinguishes this catalog from the bundled seed in storage. */
  get key(): string {
    return `api:${this.api.baseUrl}`;
  }

  async sync(since: string | null): Promise<CatalogSyncResponse> {
    try {
      return await this.api.request<CatalogSyncResponse>('GET', '/catalog/sync', {
        query: { since: since ?? undefined, limit: PAGE_SIZE },
      });
    } catch (e) {
      if (e instanceof ApiFailure && e.code === 'resync_required') throw new ResyncRequired(e.message);
      throw e;
    }
  }
}
