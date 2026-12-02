import type { Gtin14 } from '@app/shared/gtin';
import type { CollectionEntry, Id, IsoDateTime, LogRequest, RatedLog, RateLogResult } from '@app/shared/types';
import { Emitter, type KeyValueStorage } from '../storage';
import { meanRating, RATING_MAX, type LogRecord, type PendingRating } from './ratings';

/** Matches the API's limit for a rating's note. */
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
  /** Your logs by `clientLogId`, each with its own rating (D-35). */
  logs: ReadonlyMap<string, LogRecord>;
  /** Drinks whose every rating is on the phone, so their average is worked out here. */
  ratingsKnown: ReadonlySet<Id>;
}

/** A log waiting to be sent to `POST /collection`. `drinkId` is local only (older saves lack it). */
export interface QueuedLog extends LogRequest {
  drinkId?: Id;
}

/** An Undo waiting to be sent to `DELETE /collection/logs/:clientLogId` (D-41). */
export interface QueuedDeletion {
  clientLogId: string;
  drinkId: Id;
}

export interface UndoResult {
  drinkId: Id;
  /** True when it was the drink's last log here, so the drink left your collection. */
  removedEntry: boolean;
}

interface Persisted {
  entries: CollectionEntry[];
  outbox: QueuedLog[];
  history?: (LogHistory & { drinkId: Id })[];
  logs?: LogRecord[];
  pendingRatings?: PendingRating[];
  ratingsKnown?: Id[];
  deletions?: QueuedDeletion[];
}

export interface LogInput {
  drinkId: Id;
  gtin: Gtin14;
  seenAt: IsoDateTime;
}

export interface RatingInput {
  /** 1-5, or null to clear the rating and its note. */
  rating: number | null;
  note: string | null;
}

export class CollectionError extends Error {}

const EMPTY: CollectionSnapshot = { userId: null, entries: new Map(), history: new Map(), logs: new Map(), ratingsKnown: new Set() };

/**
 * The signed-in user's collection, kept on the phone (D-04, D-11). Every log is queued in an
 * outbox and every rating in a pending list, keyed by the log's `clientLogId` (D-35);
 * `CollectionSync` sends them and merges the server's list back. The first log of a drink adds
 * the entry right away, so the "added" moment never waits on the network.
 */
export class CollectionStore extends Emitter {
  private snapshot: CollectionSnapshot = EMPTY;
  private outboxItems: QueuedLog[] = [];
  private pending = new Map<string, PendingRating>();
  private deletionItems: QueuedDeletion[] = [];
  /**
   * Drinks a quick-add logged on the server (`recordServerLog`) that no pull has listed yet. A pull
   * already in flight when the quick-add landed must not drop them (nothing is queued to protect them).
   */
  private serverLogged = new Set<Id>();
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

  pendingRatings(): PendingRating[] {
    return [...this.pending.values()];
  }

  deletions(): readonly QueuedDeletion[] {
    return this.deletionItems;
  }

  /** Drinks an unsent Undo took out of the collection, so a pull or pending-drink fetch can't bring them back. */
  queuedRemovals(): ReadonlySet<Id> {
    return new Set(this.deletionItems.map((d) => d.drinkId).filter((id) => !this.snapshot.entries.has(id)));
  }

  /** Called after the user logs or rates (not after server merges), so sync can start. */
  onLocalChange: () => void = () => undefined;

  /** True when anything is waiting to be sent. */
  hasUnsent(): boolean {
    return this.outboxItems.length > 0 || this.pending.size > 0 || this.deletionItems.length > 0;
  }

  /** Switches to a user's saved collection, or clears it for a guest. */
  async setUser(userId: Id | null): Promise<void> {
    const generation = ++this.generation;
    this.pendingUser = userId;
    if (userId !== this.snapshot.userId) this.serverLogged = new Set();
    if (userId === this.snapshot.userId) return;
    if (!userId) {
      this.outboxItems = [];
      this.pending = new Map();
      this.deletionItems = [];
      this.publish(EMPTY);
      return;
    }
    const raw = await this.storage.get(key(userId));
    if (generation !== this.generation) return;
    const saved = parsePersisted(raw);
    if (raw && !saved) await this.storage.remove(key(userId));
    if (generation !== this.generation) return;
    this.outboxItems = saved?.outbox ?? [];
    this.pending = new Map((saved?.pendingRatings ?? []).map((p) => [p.clientLogId, p]));
    this.deletionItems = saved?.deletions ?? [];
    // Saves from before D-35 carry rating/notes on entries and no average; the next sync fixes them.
    const entries = (saved?.entries ?? []).map((e) => ({ ...e, averageRating: e.averageRating ?? null, lastLog: e.lastLog ?? null }));
    // Collections saved before history existed count each entry as one log.
    const history = saved?.history ?? entries.map((e) => ({ drinkId: e.drinkId, count: 1, lastLoggedAt: e.firstLoggedAt }));
    // Logs still in the outbox are logs made here, even in saves from before logs were kept.
    const logs = new Map((saved?.logs ?? []).map((l) => [l.clientLogId, l]));
    for (const q of this.outboxItems) {
      if (q.drinkId && !logs.has(q.clientLogId)) logs.set(q.clientLogId, newLog(q.clientLogId, q.drinkId, q.seenAt));
    }
    this.publish({
      userId,
      entries: new Map(entries.map((e) => [e.drinkId, e])),
      history: new Map(history.map(({ drinkId, count, lastLoggedAt }) => [drinkId, { count, lastLoggedAt }])),
      logs,
      ratingsKnown: new Set(saved?.ratingsKnown ?? []),
    });
  }

  /**
   * Logs a drink. `addedToCollection` is true only the first time (it triggers the stamp moment).
   * `clientLogId` names this log, so it can be rated.
   */
  async log(input: LogInput): Promise<{ addedToCollection: boolean; entry: CollectionEntry; clientLogId: string }> {
    const userId = this.requireUser();
    const clientLogId = this.newId();
    this.outboxItems = [...this.outboxItems, { clientLogId, barcode: input.gtin, format: 'gtin14', seenAt: input.seenAt, drinkId: input.drinkId }];
    const history = this.withLog(input.drinkId, input.seenAt);
    const logs = new Map(this.snapshot.logs).set(clientLogId, newLog(clientLogId, input.drinkId, input.seenAt));
    const existing = this.snapshot.entries.get(input.drinkId);
    if (existing) {
      this.publish({ ...this.snapshot, history, logs });
      await this.save(userId);
      this.onLocalChange();
      return { addedToCollection: false, entry: existing, clientLogId };
    }
    const entry: CollectionEntry = {
      drinkId: input.drinkId,
      firstLoggedAt: input.seenAt,
      firstVariantGtin: input.gtin,
      averageRating: null,
      lastLog: { clientLogId, seenAt: input.seenAt, rating: null, note: null, ratedAt: null },
      updatedAt: input.seenAt,
    };
    // A drink first logged here has all its ratings here, so its average is worked out locally.
    const ratingsKnown = new Set(this.snapshot.ratingsKnown).add(input.drinkId);
    this.publish({ ...this.snapshot, userId, entries: new Map(this.snapshot.entries).set(entry.drinkId, entry), history, logs, ratingsKnown });
    await this.save(userId);
    this.onLocalChange();
    return { addedToCollection: true, entry, clientLogId };
  }

  /**
   * Undo (D-41): removes one log. A log still queued leaves the outbox; the deletion is queued
   * either way, since a send may already be in flight. Its unsent rating goes too, and its reminder
   * with it (services cancels a reminder once its log is gone). The drink leaves the collection
   * with its last log; otherwise its dates move to the logs left here, and the next pull corrects
   * them with any logged on other phones. Returns null when the log is already gone.
   */
  async undo(clientLogId: string): Promise<UndoResult | null> {
    const userId = this.requireUser();
    const log = this.snapshot.logs.get(clientLogId);
    if (!log) return null;
    const { drinkId } = log;
    this.outboxItems = this.outboxItems.filter((q) => q.clientLogId !== clientLogId);
    this.deletionItems = [...this.deletionItems.filter((d) => d.clientLogId !== clientLogId), { clientLogId, drinkId }];
    this.pending = new Map(this.pending);
    this.pending.delete(clientLogId);
    const logs = new Map(this.snapshot.logs);
    logs.delete(clientLogId);
    const left = [...logs.values()].filter((l) => l.drinkId === drinkId).sort((a, b) => Date.parse(a.seenAt) - Date.parse(b.seenAt));
    // The private count can lag in saves from before history existed: logs still here keep the drink.
    const count = Math.max((this.snapshot.history.get(drinkId)?.count ?? 1) - 1, left.length);
    const history = new Map(this.snapshot.history);
    const entries = new Map(this.snapshot.entries);
    let ratingsKnown = this.snapshot.ratingsKnown;
    const entry = entries.get(drinkId);
    const removedEntry = count <= 0;
    if (removedEntry) this.serverLogged.delete(drinkId);
    if (removedEntry) {
      history.delete(drinkId);
      entries.delete(drinkId);
      if (ratingsKnown.has(drinkId)) (ratingsKnown = new Set(ratingsKnown)).delete(drinkId);
    } else {
      const newest = left.at(-1);
      const firstLoggedAt = entry && entry.firstLoggedAt === log.seenAt && left[0] ? left[0].seenAt : entry?.firstLoggedAt;
      history.set(drinkId, { count, lastLoggedAt: newest?.seenAt ?? firstLoggedAt ?? log.seenAt });
      if (entry) {
        const lastLog = entry.lastLog?.clientLogId === clientLogId ? (newest ? toLastLog(newest) : null) : entry.lastLog;
        entries.set(drinkId, { ...entry, firstLoggedAt: firstLoggedAt ?? entry.firstLoggedAt, lastLog });
      }
    }
    this.publish({ ...this.snapshot, entries, history, logs, ratingsKnown });
    await this.save(userId);
    this.onLocalChange();
    return { drinkId, removedEntry };
  }

  private withLog(drinkId: Id, seenAt: IsoDateTime): Map<Id, LogHistory> {
    const prev = this.snapshot.history.get(drinkId);
    const lastLoggedAt = prev && Date.parse(prev.lastLoggedAt) > Date.parse(seenAt) ? prev.lastLoggedAt : seenAt;
    return new Map(this.snapshot.history).set(drinkId, { count: (prev?.count ?? 0) + 1, lastLoggedAt });
  }

  /**
   * Saves (or, with a null rating, clears) one log's rating (D-35). Applied here at once and
   * queued for the server; the note is trimmed, and empty clears it.
   */
  async rate(clientLogId: string, input: RatingInput, now: IsoDateTime): Promise<LogRecord> {
    const userId = this.requireUser();
    const log = this.snapshot.logs.get(clientLogId);
    if (!log) throw new CollectionError('That log is not on this phone.');
    const { rating } = input;
    if (rating !== null && (!Number.isInteger(rating) || rating < 1 || rating > RATING_MAX)) throw new CollectionError('Rating must be 1 to 5.');
    const note = rating === null ? null : input.note?.trim() || null;
    if (note && note.length > NOTES_MAX_LENGTH) throw new CollectionError(`Notes can be up to ${NOTES_MAX_LENGTH} characters.`);
    const next: LogRecord = { ...log, rating, note, ratedAt: now };
    this.pending = new Map(this.pending).set(clientLogId, { clientLogId, drinkId: log.drinkId, rating, note, ratedAt: now });
    this.publish({ ...this.snapshot, logs: new Map(this.snapshot.logs).set(clientLogId, next) });
    await this.save(userId);
    this.onLocalChange();
    return next;
  }

  // ---- Server reconciliation (CollectionSync). Each call names the user it was made for and
  // does nothing if the store has switched users since.

  /** The server accepted a queued log; its entry is the authority. */
  async ackLog(userId: Id, clientLogId: string, entry: CollectionEntry): Promise<void> {
    if (!this.isCurrent(userId)) return;
    this.outboxItems = this.outboxItems.filter((l) => l.clientLogId !== clientLogId);
    // Undone while the send was in flight: its deletion follows, so this entry is already stale.
    if (this.isUndone(clientLogId)) return this.save(userId);
    const logs = new Map(this.snapshot.logs);
    this.takeLastLog(logs, entry);
    // A drink first logged on this phone may already have ratings from another one.
    const ratingsKnown = this.checkKnown(this.snapshot.ratingsKnown, logs, [entry]);
    this.publish({ ...this.snapshot, entries: new Map(this.snapshot.entries).set(entry.drinkId, entry), logs, ratingsKnown });
    await this.save(userId);
  }

  /**
   * A log the server already made (a quick-add logs the new drink itself, #14): the entry and the
   * log go in as if sent, with nothing queued.
   */
  async recordServerLog(userId: Id, entry: CollectionEntry, clientLogId: string, seenAt: IsoDateTime): Promise<void> {
    if (!this.isCurrent(userId)) return;
    this.serverLogged.add(entry.drinkId);
    const logs = new Map(this.snapshot.logs).set(clientLogId, newLog(clientLogId, entry.drinkId, seenAt));
    const ratingsKnown = new Set(this.snapshot.ratingsKnown).add(entry.drinkId);
    this.publish({ ...this.snapshot, entries: new Map(this.snapshot.entries).set(entry.drinkId, entry), history: this.withLog(entry.drinkId, seenAt), logs, ratingsKnown });
    await this.save(userId);
  }

  /** The server removed (or never had) an undone log. */
  async ackDeletion(userId: Id, clientLogId: string): Promise<void> {
    if (!this.isCurrent(userId)) return;
    this.deletionItems = this.deletionItems.filter((d) => d.clientLogId !== clientLogId);
    await this.save(userId);
  }

  private isUndone(clientLogId: string): boolean {
    return this.deletionItems.some((d) => d.clientLogId === clientLogId);
  }

  /** The server refused a queued log for good (unknown barcode, invalid). Resending won't help. */
  async dropLog(userId: Id, clientLogId: string): Promise<void> {
    if (!this.isCurrent(userId)) return;
    this.outboxItems = this.outboxItems.filter((l) => l.clientLogId !== clientLogId);
    // The log will never exist on the server, so it can't be rated or counted in the average either.
    this.pending = new Map(this.pending);
    this.pending.delete(clientLogId);
    const logs = new Map(this.snapshot.logs);
    logs.delete(clientLogId);
    this.publish({ ...this.snapshot, logs });
    await this.save(userId);
  }

  /**
   * The server applied (or, holding a newer one, kept its own) rating. Keeps a newer change made
   * while the request was in flight, and takes the server's average for the drink.
   */
  async ackRating(userId: Id, sent: PendingRating, result: RateLogResult): Promise<void> {
    if (!this.isCurrent(userId)) return;
    // Undone while the rating was in flight: the server's average still counts it, and the pull fixes it.
    if (this.isUndone(sent.clientLogId)) return;
    const current = this.pending.get(sent.clientLogId);
    let logs = this.snapshot.logs;
    if (current && current.ratedAt === sent.ratedAt) {
      this.pending = new Map(this.pending);
      this.pending.delete(sent.clientLogId);
      const log = logs.get(sent.clientLogId);
      if (log && result.log && result.log.ratedAt > sent.ratedAt) {
        // The server kept a newer rating from another phone: show that one.
        logs = new Map(logs).set(log.clientLogId, fromServer(result.log));
      } else if (log && sent.rating !== null && result.log === null) {
        // The server holds a newer clear from another phone: the rating is gone there, so here too.
        logs = new Map(logs).set(log.clientLogId, { ...log, rating: null, note: null });
      }
    }
    const entry = this.snapshot.entries.get(sent.drinkId);
    const entries = entry ? new Map(this.snapshot.entries).set(sent.drinkId, { ...entry, averageRating: result.averageRating }) : this.snapshot.entries;
    const ratingsKnown = this.checkKnown(this.snapshot.ratingsKnown, logs, [{ drinkId: sent.drinkId, averageRating: result.averageRating }]);
    this.publish({ ...this.snapshot, entries, logs, ratingsKnown });
    await this.save(userId);
  }

  /** A rating the server will never take (its log was refused). */
  async dropRating(userId: Id, clientLogId: string): Promise<void> {
    if (!this.isCurrent(userId)) return;
    this.pending = new Map(this.pending);
    this.pending.delete(clientLogId);
    await this.save(userId);
  }

  /**
   * Lays the server's rated logs of a drink over the phone's (`GET /collection/:drinkId/ratings`).
   * Unsent changes win. With `complete`, a rating here the server doesn't list was cleared
   * elsewhere, and from then on the drink's average is worked out here.
   */
  async mergeRatings(userId: Id, drinkId: Id, serverLogs: RatedLog[], complete: boolean, pendingAtStart: ReadonlySet<string> = new Set()): Promise<void> {
    if (!this.isCurrent(userId)) return;
    // A rating unsent when the fetch started may have landed after the server answered it.
    const held = (id: string) => this.pending.has(id) || pendingAtStart.has(id);
    const logs = new Map(this.snapshot.logs);
    const listed = new Set(serverLogs.map((l) => l.clientLogId));
    for (const l of serverLogs) {
      const here = logs.get(l.clientLogId);
      if (held(l.clientLogId) || (here?.ratedAt && here.ratedAt > l.ratedAt)) continue;
      logs.set(l.clientLogId, fromServer(l));
    }
    if (complete) {
      for (const l of logs.values()) {
        const sent = !this.outboxItems.some((q) => q.clientLogId === l.clientLogId);
        if (l.drinkId === drinkId && l.rating !== null && !listed.has(l.clientLogId) && !held(l.clientLogId) && sent) {
          logs.set(l.clientLogId, { ...l, rating: null, note: null });
        }
      }
    }
    const ratingsKnown = complete ? new Set(this.snapshot.ratingsKnown).add(drinkId) : this.snapshot.ratingsKnown;
    this.publish({ ...this.snapshot, logs, ratingsKnown });
    await this.save(userId);
  }

  /** Replaces the collection with the server's list (`GET /collection`), keeping entries whose first log hasn't been sent yet. */
  async mergeServer(userId: Id, serverEntries: CollectionEntry[]): Promise<void> {
    if (!this.isCurrent(userId)) return;
    const waiting = new Set(this.outboxItems.map((l) => l.drinkId).filter((id): id is Id => !!id));
    // While an Undo is unsent, the phone's view of that drink wins, including its absence (D-41).
    const undoing = new Set(this.deletionItems.map((d) => d.drinkId));
    const entries = new Map<Id, CollectionEntry>();
    for (const e of serverEntries) if (!undoing.has(e.drinkId)) entries.set(e.drinkId, e);
    for (const id of entries.keys()) this.serverLogged.delete(id);
    for (const [id, e] of this.snapshot.entries) {
      if (!entries.has(id) && (waiting.has(id) || undoing.has(id) || this.serverLogged.has(id))) entries.set(id, e);
    }
    // A drink removed elsewhere (an Undo on another phone) leaves no history or logs behind.
    const history = new Map([...this.snapshot.history].filter(([id]) => entries.has(id)));
    for (const e of entries.values()) if (!history.has(e.drinkId)) history.set(e.drinkId, { count: 1, lastLoggedAt: e.firstLoggedAt });
    const logs = new Map([...this.snapshot.logs].filter(([, l]) => entries.has(l.drinkId)));
    for (const e of serverEntries) if (!undoing.has(e.drinkId)) this.takeLastLog(logs, e);
    const ratingsKnown = this.checkKnown(this.snapshot.ratingsKnown, logs, serverEntries);
    this.publish({ ...this.snapshot, userId, entries, history, logs, ratingsKnown });
    await this.save(userId);
  }

  /**
   * Keeps the server's most recent log of a drink, so "Rate your last log" works on a phone that
   * didn't make it. An unsent change to that log wins, and so does a newer rating made here.
   */
  private takeLastLog(logs: Map<string, LogRecord>, entry: CollectionEntry): void {
    const last = entry.lastLog;
    if (!last || this.pending.has(last.clientLogId) || this.isUndone(last.clientLogId)) return;
    const here = logs.get(last.clientLogId);
    if (here?.ratedAt && (!last.ratedAt || here.ratedAt > last.ratedAt)) return;
    logs.set(last.clientLogId, { clientLogId: last.clientLogId, drinkId: entry.drinkId, seenAt: last.seenAt, rating: last.rating, note: last.note, ratedAt: last.ratedAt });
  }

  /**
   * A drink's average is worked out here only while the phone agrees with the server. When the
   * server's average differs and nothing is waiting to be sent, a rating was made elsewhere (or the
   * drink had ratings before this phone): the server's figure is used until the drink page fetches them.
   */
  private checkKnown(known: ReadonlySet<Id>, logs: ReadonlyMap<string, LogRecord>, server: { drinkId: Id; averageRating: number | null }[]): ReadonlySet<Id> {
    let next: Set<Id> | null = null;
    for (const { drinkId, averageRating } of server) {
      if (!known.has(drinkId) || [...this.pending.values()].some((p) => p.drinkId === drinkId)) continue;
      const here = meanRating([...logs.values()].filter((l) => l.drinkId === drinkId && l.rating !== null).map((l) => l.rating as number));
      if (here !== averageRating) (next ??= new Set(known)).delete(drinkId);
    }
    return next ?? known;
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
      logs: [...this.snapshot.logs.values()],
      pendingRatings: [...this.pending.values()],
      ratingsKnown: [...this.snapshot.ratingsKnown],
      deletions: this.deletionItems,
    };
    await this.storage.set(key(userId), JSON.stringify(data));
  }

  private publish(next: CollectionSnapshot): void {
    this.snapshot = next;
    this.emit();
  }
}

function newLog(clientLogId: string, drinkId: Id, seenAt: IsoDateTime): LogRecord {
  return { clientLogId, drinkId, seenAt, rating: null, note: null, ratedAt: null };
}

function toLastLog(l: LogRecord): NonNullable<CollectionEntry['lastLog']> {
  return { clientLogId: l.clientLogId, seenAt: l.seenAt, rating: l.rating, note: l.note, ratedAt: l.ratedAt };
}

function fromServer(l: RatedLog): LogRecord {
  return { clientLogId: l.clientLogId, drinkId: l.drinkId, seenAt: l.seenAt, rating: l.rating, note: l.note, ratedAt: l.ratedAt };
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const isStr = (v: unknown): v is string => typeof v === 'string';
const isRatingOrNull = (v: unknown) => v === null || (Number.isInteger(v) && (v as number) >= 1 && (v as number) <= RATING_MAX);

const validLog = (l: unknown): l is LogRecord =>
  isObject(l) && isStr(l.clientLogId) && isStr(l.drinkId) && isStr(l.seenAt) && isRatingOrNull(l.rating) && (l.note === null || isStr(l.note)) && (l.ratedAt === null || isStr(l.ratedAt));

const validPending = (p: unknown): p is PendingRating =>
  isObject(p) && isStr(p.clientLogId) && isStr(p.drinkId) && isRatingOrNull(p.rating) && (p.note === null || isStr(p.note)) && isStr(p.ratedAt);

const validDeletion = (d: unknown): d is QueuedDeletion => isObject(d) && isStr(d.clientLogId) && isStr(d.drinkId);

/** Saved data from an older or broken build is dropped rather than trusted. */
function parsePersisted(raw: string | null): Persisted | null {
  if (!raw) return null;
  try {
    const data: unknown = JSON.parse(raw);
    if (!isObject(data)) return null;
    const { entries, outbox, history, logs, pendingRatings, ratingsKnown, deletions } = data;
    if (!Array.isArray(entries) || !Array.isArray(outbox)) return null;
    const validEntry = (e: unknown) => isObject(e) && isStr(e.drinkId) && isStr(e.firstLoggedAt);
    if (!entries.every(validEntry)) return null;
    const validHistory = (h: unknown) => isObject(h) && isStr(h.drinkId) && Number.isInteger(h.count) && isStr(h.lastLoggedAt);
    // History, logs and unsent ratings with a bad shape are dropped one by one (or rebuilt); the
    // rest of the save is kept, so the user never loses their collection or unsent logs.
    const historyOk = Array.isArray(history) && history.every(validHistory);
    return {
      entries: entries as CollectionEntry[],
      outbox: outbox as QueuedLog[],
      ...(historyOk ? { history: history as NonNullable<Persisted['history']> } : null),
      ...(Array.isArray(logs) ? { logs: logs.filter(validLog) } : null),
      ...(Array.isArray(pendingRatings) ? { pendingRatings: pendingRatings.filter(validPending) } : null),
      ...(Array.isArray(ratingsKnown) ? { ratingsKnown: ratingsKnown.filter(isStr) } : null),
      ...(Array.isArray(deletions) ? { deletions: deletions.filter(validDeletion) } : null),
    };
  } catch {
    return null;
  }
}

function key(userId: Id): string {
  return `collection:v1:${userId}`;
}
