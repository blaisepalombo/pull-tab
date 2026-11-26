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

interface Persisted {
  entries: CollectionEntry[];
  outbox: LogRequest[];
  history?: (LogHistory & { drinkId: Id })[];
}

export interface LogInput {
  drinkId: Id;
  gtin: Gtin14;
  seenAt: IsoDateTime;
}

export class CollectionError extends Error {}

const EMPTY: CollectionSnapshot = { userId: null, entries: new Map(), history: new Map() };

/**
 * The signed-in user's collection, kept on the phone (D-04, D-11). Every log is queued
 * in an outbox for the API (milestone 4 sends it); the first log of a drink adds an entry.
 */
export class CollectionStore extends Emitter {
  private snapshot: CollectionSnapshot = EMPTY;
  private outboxItems: LogRequest[] = [];
  /** Bumped by every setUser call, so a slower earlier load can't overwrite a later one. */
  private generation = 0;

  constructor(
    private readonly storage: KeyValueStorage,
    private readonly newId: () => string,
  ) {
    super();
  }

  getSnapshot = (): CollectionSnapshot => this.snapshot;

  outbox(): readonly LogRequest[] {
    return this.outboxItems;
  }

  /** Switches to a user's saved collection, or clears it for a guest. */
  async setUser(userId: Id | null): Promise<void> {
    const generation = ++this.generation;
    this.pendingUser = userId;
    if (userId === this.snapshot.userId) return;
    if (!userId) {
      this.outboxItems = [];
      this.publish(EMPTY);
      return;
    }
    const raw = await this.storage.get(key(userId));
    if (generation !== this.generation) return;
    const saved = parsePersisted(raw);
    if (raw && !saved) await this.storage.remove(key(userId));
    if (generation !== this.generation) return;
    this.outboxItems = saved?.outbox ?? [];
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
    this.outboxItems = [...this.outboxItems, { clientLogId: this.newId(), barcode: input.gtin, format: 'gtin14', seenAt: input.seenAt }];
    const history = this.withLog(input.drinkId, input.seenAt);
    const existing = this.snapshot.entries.get(input.drinkId);
    if (existing) {
      this.publish({ ...this.snapshot, history });
      await this.save(userId);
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
    this.publish({ ...this.snapshot, entries: new Map(this.snapshot.entries).set(drinkId, next) });
    await this.save(userId);
    return next;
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
    const { entries, outbox, history } = data as Record<string, unknown>;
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
      outbox: outbox as LogRequest[],
      ...(historyOk ? { history: history as NonNullable<Persisted['history']> } : null),
    };
  } catch {
    return null;
  }
}

function key(userId: Id): string {
  return `collection:v1:${userId}`;
}
