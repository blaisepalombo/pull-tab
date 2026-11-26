import type { Gtin14 } from '@app/shared/gtin';
import type { CollectionEntry, Id, IsoDateTime, LogRequest, UpdateEntryRequest } from '@app/shared/types';
import { Emitter, type KeyValueStorage } from '../storage';

/** Matches the API's limit for notes. */
export const NOTES_MAX_LENGTH = 500;

/**
 * Your own log history for one drink. Private (D-12 exception): it only orders your
 * Collection by "Most logged" and "Recently logged". It is never shown as a number,
 * never totalled, never earns a badge and never reaches the feed.
 */
export interface LogHistory {
  count: number;
  lastLoggedAt: IsoDateTime;
}

export interface CollectionSnapshot {
  /** Null for guests: nothing is logged. */
  userId: Id | null;
  entries: ReadonlyMap<Id, CollectionEntry>;
  history: ReadonlyMap<Id, LogHistory>;
}

/** A log waiting to be sent to `POST /collection`. `drinkId` is local only (older saves lack it). */
export interface QueuedLog extends LogRequest {
  drinkId?: Id;
}

interface Persisted {
  entries: CollectionEntry[];
  outbox: QueuedLog[];
  history?: (LogHistory & { drinkId: Id })[];
  /** Rating and notes edits not yet sent to `PATCH /collection/:drinkId`. */
  pendingUpdates?: { drinkId: Id; patch: UpdateEntryRequest }[];
}

export interface LogInput {
  drinkId: Id;
  gtin: Gtin14;
  seenAt: IsoDateTime;
}

export class CollectionError extends Error {}

const EMPTY: CollectionSnapshot = { userId: null, entries: new Map(), history: new Map() };

/**
 * The signed-in user's collection, kept on the phone (D-04, D-11). Every log is queued in
 * an outbox and every rating/notes edit in a pending list; `CollectionSync` sends them and
 * merges the server's list back. The first log of a drink adds the entry right away, so the
 * "added" moment never waits on the network.
 */
export class CollectionStore extends Emitter {
  private snapshot: CollectionSnapshot = EMPTY;
  private outboxItems: QueuedLog[] = [];
  private pendingUpdates = new Map<Id, UpdateEntryRequest>();
  /** Bumped by every setUser call, so a slower earlier load can't overwrite a later one. */
  private generation = 0;

  constructor(
    private readonly storage: KeyValueStorage,
    private readonly newId: () => string,
  ) {
    super();
  }

  getSnapshot = (): CollectionSnapshot => this.snapshot;

  outbox(): readonly QueuedLog[] {
    return this.outboxItems;
  }

  pending(): [Id, UpdateEntryRequest][] {
    return [...this.pendingUpdates];
  }

  /** Called after the user logs or edits (not after server merges), so sync can start. */
  onLocalChange: () => void = () => undefined;

  /** True when anything is waiting to be sent. */
  hasUnsent(): boolean {
    return this.outboxItems.length > 0 || this.pendingUpdates.size > 0;
  }

  /** Switches to a user's saved collection, or clears it for a guest. */
  async setUser(userId: Id | null): Promise<void> {
    const generation = ++this.generation;
    this.pendingUser = userId;
    if (userId === this.snapshot.userId) return;
    if (!userId) {
      this.outboxItems = [];
      this.pendingUpdates = new Map();
      this.publish(EMPTY);
      return;
    }
    const raw = await this.storage.get(key(userId));
    if (generation !== this.generation) return;
    const saved = parsePersisted(raw);
    if (raw && !saved) await this.storage.remove(key(userId));
    if (generation !== this.generation) return;
    this.outboxItems = saved?.outbox ?? [];
    this.pendingUpdates = new Map((saved?.pendingUpdates ?? []).map((u) => [u.drinkId, u.patch]));
    const entries = saved?.entries ?? [];
    // Collections saved before history existed count each entry as one log.
    const history = saved?.history ?? entries.map((e) => ({ drinkId: e.drinkId, count: 1, lastLoggedAt: e.firstLoggedAt }));
    this.publish({
      userId,
      entries: new Map(entries.map((e) => [e.drinkId, e])),
      history: new Map(history.map(({ drinkId, count, lastLoggedAt }) => [drinkId, { count, lastLoggedAt }])),
    });
  }

  /** Logs a drink. `addedToCollection` is true only the first time (it triggers the stamp moment). */
  async log(input: LogInput): Promise<{ addedToCollection: boolean; entry: CollectionEntry }> {
    const userId = this.requireUser();
    this.outboxItems = [
      ...this.outboxItems,
      { clientLogId: this.newId(), barcode: input.gtin, format: 'gtin14', seenAt: input.seenAt, drinkId: input.drinkId },
    ];
    const history = this.withLog(input.drinkId, input.seenAt);
    const existing = this.snapshot.entries.get(input.drinkId);
    if (existing) {
      this.publish({ ...this.snapshot, history });
      await this.save(userId);
      this.onLocalChange();
      return { addedToCollection: false, entry: existing };
    }
    const entry: CollectionEntry = {
      drinkId: input.drinkId,
      firstLoggedAt: input.seenAt,
      firstVariantGtin: input.gtin,
      rating: null,
      notes: null,
      updatedAt: input.seenAt,
    };
    this.publish({ userId, entries: new Map(this.snapshot.entries).set(entry.drinkId, entry), history });
    await this.save(userId);
    this.onLocalChange();
    return { addedToCollection: true, entry };
  }

  private withLog(drinkId: Id, seenAt: IsoDateTime): Map<Id, LogHistory> {
    const prev = this.snapshot.history.get(drinkId);
    const lastLoggedAt = prev && Date.parse(prev.lastLoggedAt) > Date.parse(seenAt) ? prev.lastLoggedAt : seenAt;
    return new Map(this.snapshot.history).set(drinkId, { count: (prev?.count ?? 0) + 1, lastLoggedAt });
  }

  /** Sets rating (whole number 1–5, or null) and notes (trimmed, empty clears them). */
  async update(drinkId: Id, patch: UpdateEntryRequest, now: IsoDateTime): Promise<CollectionEntry> {
    const userId = this.requireUser();
    const existing = this.snapshot.entries.get(drinkId);
    if (!existing) throw new CollectionError('That drink is not in your collection.');
    const next: CollectionEntry = { ...existing, updatedAt: now };
    if (patch.rating !== undefined) {
      const r = patch.rating;
      if (r !== null && (!Number.isInteger(r) || r < 1 || r > 5)) throw new CollectionError('Rating must be 1 to 5.');
      next.rating = r;
    }
    if (patch.notes !== undefined) {
      const notes = patch.notes?.trim() ?? '';
      if (notes.length > NOTES_MAX_LENGTH) throw new CollectionError(`Notes can be up to ${NOTES_MAX_LENGTH} characters.`);
      next.notes = notes === '' ? null : notes;
    }
    const queued = { ...this.pendingUpdates.get(drinkId) };
    if (patch.rating !== undefined) queued.rating = next.rating;
    if (patch.notes !== undefined) queued.notes = next.notes;
    this.pendingUpdates = new Map(this.pendingUpdates).set(drinkId, queued);
    this.publish({ ...this.snapshot, entries: new Map(this.snapshot.entries).set(drinkId, next) });
    await this.save(userId);
    this.onLocalChange();
    return next;
  }

  // ---- Server reconciliation (CollectionSync). Each call names the user it was made for and
  // does nothing if the store has switched users since.

  /** The server accepted a queued log; its entry is the authority, with unsent edits on top. */
  async ackLog(userId: Id, clientLogId: string, entry: CollectionEntry): Promise<void> {
    if (!this.isCurrent(userId)) return;
    this.outboxItems = this.outboxItems.filter((l) => l.clientLogId !== clientLogId);
    this.publish({ ...this.snapshot, entries: new Map(this.snapshot.entries).set(entry.drinkId, this.overlay(entry)) });
    await this.save(userId);
  }

  /** The server refused a queued log for good (unknown barcode, invalid). Resending won't help. */
  async dropLog(userId: Id, clientLogId: string): Promise<void> {
    if (!this.isCurrent(userId)) return;
    this.outboxItems = this.outboxItems.filter((l) => l.clientLogId !== clientLogId);
    await this.save(userId);
  }

  /** The server applied an edit. Keeps any newer edit made while the request was in flight. */
  async ackUpdate(userId: Id, drinkId: Id, sent: UpdateEntryRequest, entry: CollectionEntry): Promise<void> {
    if (!this.isCurrent(userId)) return;
    const current = this.pendingUpdates.get(drinkId);
    if (current && JSON.stringify(current) === JSON.stringify(sent)) {
      this.pendingUpdates = new Map(this.pendingUpdates);
      this.pendingUpdates.delete(drinkId);
    }
    this.publish({ ...this.snapshot, entries: new Map(this.snapshot.entries).set(drinkId, this.overlay(entry)) });
    await this.save(userId);
  }

  async dropUpdate(userId: Id, drinkId: Id): Promise<void> {
    if (!this.isCurrent(userId)) return;
    this.pendingUpdates = new Map(this.pendingUpdates);
    this.pendingUpdates.delete(drinkId);
    await this.save(userId);
  }

  /**
   * Replaces the collection with the server's list (`GET /collection`), keeping entries whose
   * first log hasn't been sent yet and laying unsent edits on top.
   */
  async mergeServer(userId: Id, serverEntries: CollectionEntry[]): Promise<void> {
    if (!this.isCurrent(userId)) return;
    const waiting = new Set(this.outboxItems.map((l) => l.drinkId).filter((id): id is Id => !!id));
    const entries = new Map<Id, CollectionEntry>();
    for (const e of serverEntries) entries.set(e.drinkId, this.overlay(e));
    for (const [id, e] of this.snapshot.entries) if (!entries.has(id) && waiting.has(id)) entries.set(id, e);
    const history = new Map(this.snapshot.history);
    for (const e of entries.values()) if (!history.has(e.drinkId)) history.set(e.drinkId, { count: 1, lastLoggedAt: e.firstLoggedAt });
    this.publish({ userId, entries, history });
    await this.save(userId);
  }

  private overlay(entry: CollectionEntry): CollectionEntry {
    const patch = this.pendingUpdates.get(entry.drinkId);
    if (!patch) return entry;
    return {
      ...entry,
      ...(patch.rating !== undefined ? { rating: patch.rating } : null),
      ...(patch.notes !== undefined ? { notes: patch.notes } : null),
    };
  }

  private isCurrent(userId: Id): boolean {
    return this.snapshot.userId === userId && this.pendingUser === userId;
  }

  private pendingUser: Id | null = null;

  /** The user the store shows, once any switch in progress has finished. */
  private requireUser(): Id {
    const { userId } = this.snapshot;
    if (!userId || userId !== this.pendingUser) throw new CollectionError('Sign in to log drinks.');
    return userId;
  }

  private async save(userId: Id): Promise<void> {
    const data: Persisted = {
      entries: [...this.snapshot.entries.values()],
      outbox: this.outboxItems,
      history: [...this.snapshot.history].map(([drinkId, h]) => ({ drinkId, ...h })),
      pendingUpdates: [...this.pendingUpdates].map(([drinkId, patch]) => ({ drinkId, patch })),
    };
    await this.storage.set(key(userId), JSON.stringify(data));
  }

  private publish(next: CollectionSnapshot): void {
    this.snapshot = next;
    this.emit();
  }
}

/** Saved data from an older or broken build is dropped rather than trusted. */
function parsePersisted(raw: string | null): Persisted | null {
  if (!raw) return null;
  try {
    const data: unknown = JSON.parse(raw);
    if (typeof data !== 'object' || data === null) return null;
    const { entries, outbox, history, pendingUpdates } = data as Record<string, unknown>;
    if (!Array.isArray(entries) || !Array.isArray(outbox)) return null;
    const validEntry = (e: unknown) =>
      typeof e === 'object' && e !== null && typeof (e as CollectionEntry).drinkId === 'string' && typeof (e as CollectionEntry).firstLoggedAt === 'string';
    if (!entries.every(validEntry)) return null;
    const validHistory = (h: unknown) =>
      typeof h === 'object' &&
      h !== null &&
      typeof (h as { drinkId: unknown }).drinkId === 'string' &&
      Number.isInteger((h as LogHistory).count) &&
      typeof (h as LogHistory).lastLoggedAt === 'string';
    // History only orders the grid, so a bad one is rebuilt from the entries rather than
    // costing the user their collection or unsent logs.
    const historyOk = Array.isArray(history) && history.every(validHistory);
    return {
      entries: entries as CollectionEntry[],
      outbox: outbox as QueuedLog[],
      // Unsent edits with a bad shape are dropped one by one; the rest of the save is kept.
      ...(Array.isArray(pendingUpdates)
        ? {
            pendingUpdates: pendingUpdates.filter(
              (u): u is { drinkId: Id; patch: UpdateEntryRequest } =>
                typeof u === 'object' && u !== null && typeof u.drinkId === 'string' && typeof u.patch === 'object' && u.patch !== null,
            ),
          }
        : null),
      ...(historyOk ? { history: history as NonNullable<Persisted['history']> } : null),
    };
  } catch {
    return null;
  }
}

function key(userId: Id): string {
  return `collection:v1:${userId}`;
}
