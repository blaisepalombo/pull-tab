import type { CollectionEntry, LogResult, Page, RatedLog, RateLogResult } from '@app/shared/types';
import { ApiFailure, NetworkFailure, SessionExpired, type ApiClient } from '../api/ApiClient';
import type { AuthService } from '../auth/AuthService';
import { Emitter } from '../storage';
import type { CollectionStore } from './CollectionStore';

/** Codes that mean a log will never be accepted, so it leaves the queue. */
const PERMANENT_LOG_ERRORS = new Set(['validation_failed', 'invalid_barcode', 'unknown_barcode', 'ambiguous_barcode', 'client_log_id_conflict']);

export type SyncState =
  /** Everything sent and the list is current. */
  | 'synced'
  | 'syncing'
  /** Something couldn't be sent (offline or server down); it stays queued and is retried. */
  | 'waiting'
  /** Signed out by the server; queued logs wait for the next sign-in. */
  | 'signedOut';

export interface SyncSnapshot {
  state: SyncState;
  /** Drinks whose log the server refused for good, until the user has seen the notice. */
  refused: readonly string[];
}

const RETRY_MIN_MS = 15_000;
/** Enough for any one drink; past it, the server's average is shown instead of the phone's. */
const MAX_RATING_PAGES = 10;
/** Short enough that "can't reach" clears soon after the server is back. */
const RETRY_MAX_MS = 2 * 60_000;

/**
 * Sends the collection's queue to the API and pulls the server's list (D-11). Logs go first,
 * oldest first, each with its own `clientLogId`, so a resend after a dropped connection is
 * safe (the server answers 200 with the original result). Then Undos (D-41), then ratings, then `GET /collection`.
 * Failures leave everything queued and retry with backoff.
 */
export class CollectionSync extends Emitter {
  private snapshot: SyncSnapshot = { state: 'synced', refused: [] };
  private running: Promise<void> | null = null;
  private again = false;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private retryDelay = RETRY_MIN_MS;

  constructor(
    private readonly api: ApiClient,
    private readonly store: CollectionStore,
    private readonly auth: AuthService,
    private readonly timers: { set: typeof setTimeout; clear: typeof clearTimeout } = { set: setTimeout, clear: clearTimeout },
  ) {
    super();
  }

  getSnapshot = (): SyncSnapshot => this.snapshot;

  /** The user has read the refused-log notice. */
  clearRefused(): void {
    this.set({ refused: [] });
  }

  /** Starts a sync, or queues one more pass if one is already running. */
  run(): Promise<void> {
    if (this.running) {
      this.again = true;
      return this.running;
    }
    this.running = this.loop().finally(() => {
      this.running = null;
    });
    return this.running;
  }

  stop(): void {
    if (this.retryTimer) this.timers.clear(this.retryTimer);
    this.retryTimer = null;
  }

  private async loop(): Promise<void> {
    do {
      this.again = false;
      await this.pass();
    } while (this.again);
  }

  private async pass(): Promise<void> {
    const userId = this.auth.getSnapshot()?.user.id;
    if (!userId) {
      this.set({ state: this.auth.getEndedReason() === 'expired' ? 'signedOut' : 'synced' });
      return;
    }
    this.set({ state: 'syncing' });
    try {
      await this.sendLogs(userId);
      await this.sendDeletions(userId);
      await this.sendRatings(userId);
      await this.pull(userId);
      this.retryDelay = RETRY_MIN_MS;
      this.stop();
      this.set({ state: 'synced' });
    } catch (e) {
      if (e instanceof SessionExpired) {
        // A user switch mid-pass isn't a sign-out; the new user's pass runs next.
        if (this.auth.getSnapshot()) this.again = true;
        else this.set({ state: 'signedOut' });
        return;
      }
      // Offline, server down or rate limited: keep everything queued and try again later.
      this.set({ state: 'waiting' });
      this.scheduleRetry();
      if (!(e instanceof NetworkFailure) && !(e instanceof ApiFailure)) throw e;
    }
  }

  /** Stops a pass if the user signed out or someone else signed in since it started. */
  private requireSameUser(userId: string): void {
    if (this.auth.getSnapshot()?.user.id !== userId) throw new SessionExpired('The user changed.');
  }

  private async sendLogs(userId: string): Promise<void> {
    for (const queued of [...this.store.outbox()]) {
      this.requireSameUser(userId);
      const { drinkId: _local, ...body } = queued;
      try {
        const result = await this.api.request<LogResult>('POST', '/collection', { auth: true, body });
        await this.store.ackLog(userId, queued.clientLogId, result.entry);
      } catch (e) {
        if (e instanceof ApiFailure && PERMANENT_LOG_ERRORS.has(e.code)) {
          await this.store.dropLog(userId, queued.clientLogId);
          if (queued.drinkId) this.set({ refused: [...this.snapshot.refused, queued.drinkId] });
          continue;
        }
        throw e;
      }
    }
  }

  /**
   * Sends queued Undos (D-41), after the logs, so a log sent in this pass is removed again. The
   * server answers 204 whether or not it had the log, so a resend is safe.
   */
  private async sendDeletions(userId: string): Promise<void> {
    for (const queued of [...this.store.deletions()]) {
      this.requireSameUser(userId);
      try {
        await this.api.request<null>('DELETE', `/collection/logs/${encodeURIComponent(queued.clientLogId)}`, { auth: true });
      } catch (e) {
        // A malformed id can never be removed; there is nothing on the server to undo.
        if (!(e instanceof ApiFailure && e.code === 'validation_failed')) throw e;
      }
      await this.store.ackDeletion(userId, queued.clientLogId);
    }
  }

  /** Sends queued ratings (D-35), each after its log has reached the server. */
  private async sendRatings(userId: string): Promise<void> {
    const waiting = new Set(this.store.outbox().map((l) => l.clientLogId));
    for (const pending of this.store.pendingRatings()) {
      if (waiting.has(pending.clientLogId)) continue; // The log itself must reach the server first.
      this.requireSameUser(userId);
      const path = `/collection/logs/${encodeURIComponent(pending.clientLogId)}/rating`;
      try {
        const result =
          pending.rating === null
            ? await this.api.request<RateLogResult>('DELETE', path, { auth: true, query: { ratedAt: pending.ratedAt } })
            : await this.api.request<RateLogResult>('PUT', path, {
                auth: true,
                body: { rating: pending.rating, note: pending.note, ratedAt: pending.ratedAt },
              });
        await this.store.ackRating(userId, pending, result);
      } catch (e) {
        // The log isn't queued here and the server doesn't have it: it was refused, so its rating can't land.
        if (e instanceof ApiFailure && (e.code === 'log_not_found' || e.code === 'validation_failed')) {
          await this.store.dropRating(userId, pending.clientLogId);
          continue;
        }
        throw e;
      }
    }
  }

  /**
   * Fetches your rated logs of one drink (the drink page asks when it opens) and lays them over the
   * phone's. Quiet when offline: the phone's own ratings still show.
   */
  async fetchRatings(drinkId: string): Promise<void> {
    const userId = this.auth.getSnapshot()?.user.id;
    if (!userId) return;
    const pendingAtStart = new Set(this.store.pendingRatings().map((p) => p.clientLogId));
    const all: RatedLog[] = [];
    let cursor: string | undefined;
    let pages = 0;
    try {
      do {
        this.requireSameUser(userId);
        const page = await this.api.request<Page<RatedLog>>('GET', `/collection/${encodeURIComponent(drinkId)}/ratings`, {
          auth: true,
          query: { cursor, limit: 100 },
        });
        all.push(...page.items);
        cursor = page.nextCursor ?? undefined;
        pages++;
      } while (cursor && pages < MAX_RATING_PAGES);
    } catch {
      return;
    }
    await this.store.mergeRatings(userId, drinkId, all, !cursor, pendingAtStart);
  }

  private async pull(userId: string): Promise<void> {
    const all: CollectionEntry[] = [];
    let cursor: string | undefined;
    do {
      this.requireSameUser(userId);
      const page = await this.api.request<Page<CollectionEntry>>('GET', '/collection', { auth: true, query: { cursor, limit: 100 } });
      all.push(...page.items);
      cursor = page.nextCursor ?? undefined;
    } while (cursor);
    await this.store.mergeServer(userId, all);
  }

  private scheduleRetry(): void {
    if (this.retryTimer) return;
    this.retryTimer = this.timers.set(() => {
      this.retryTimer = null;
      void this.run().catch(() => undefined);
    }, this.retryDelay);
    this.retryDelay = Math.min(this.retryDelay * 2, RETRY_MAX_MS);
  }

  private set(patch: Partial<SyncSnapshot>): void {
    this.snapshot = { ...this.snapshot, ...patch };
    this.emit();
  }
}
