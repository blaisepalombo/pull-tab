import type { Gtin14 } from '@app/shared/gtin';
import type { SizeSuggestionRequest } from '@app/shared';
import { ApiFailure, type ApiClient } from '../data/api/ApiClient';
import { Emitter, type KeyValueStorage } from '../data/storage';
import { ML_PER_FL_OZ, US_CAN_OZ } from '../format/size';

const KEY = 'sizeAnswers:v1';

/** The "What size was it?" buttons (owner, #11): the common US cans, in fl oz (D-31). */
export const SIZE_CHOICES = US_CAN_OZ.map((oz) => ({ oz, ml: Math.round(oz * ML_PER_FL_OZ) }));

export interface QueuedSize {
  gtin: string;
  sizeMl: number;
  /** Who answered. Sent only while that user is signed in, so no answer counts for someone else. */
  userId: string;
}

interface Persisted {
  /** Barcodes already asked about on this phone, answered or not. Never asked again. */
  asked: string[];
  /** Answers waiting to be sent to `POST /suggestions/size`. */
  queue: QueuedSize[];
}

/** Codes that mean an answer will never be accepted, so it leaves the queue. */
const PERMANENT = new Set(['validation_failed', 'invalid_barcode', 'unknown_barcode', 'ambiguous_barcode']);

const isQueued = (q: unknown): q is QueuedSize => {
  const v = q as Partial<QueuedSize> | null;
  return !!v && typeof v.gtin === 'string' && typeof v.userId === 'string' && Number.isInteger(v.sizeMl) && (v.sizeMl ?? 0) > 0;
};

/**
 * Answers to "What size was it?" (#11), kept on the phone. Each barcode is asked about once:
 * showing the question counts, whether it's answered, skipped or ignored. Answers are queued
 * per user and sent as size suggestions when that user is signed in and online. Nothing here
 * changes the catalog: the size stays "not listed" until review (#14, #15).
 */
export class SizeAnswerStore extends Emitter {
  private asked = new Set<string>();
  private queue: QueuedSize[] = [];
  private loaded = false;
  private sending: Promise<void> | null = null;

  constructor(private readonly storage: KeyValueStorage) {
    super();
  }

  async load(): Promise<void> {
    const raw = await this.storage.get(KEY).catch(() => null);
    try {
      const saved = raw ? (JSON.parse(raw) as Partial<Persisted>) : null;
      if (saved && Array.isArray(saved.asked)) this.asked = new Set(saved.asked.filter((g) => typeof g === 'string'));
      if (saved && Array.isArray(saved.queue)) this.queue = saved.queue.filter(isQueued);
    } catch {
      await this.storage.remove(KEY).catch(() => undefined);
    }
    this.loaded = true;
    this.emit();
  }

  /** Ask only about a barcode whose size isn't known and that hasn't been asked about here. */
  shouldAsk(gtin: Gtin14, sizeMl: number | null): boolean {
    return this.loaded && sizeMl === null && !this.asked.has(gtin);
  }

  /** The question was shown: never show it again for this barcode, even if it's ignored. */
  async markAsked(gtin: Gtin14): Promise<void> {
    if (this.asked.has(gtin)) return;
    this.asked.add(gtin);
    this.emit();
    await this.save();
  }

  /** Queues an answer from this user. A skip needs no call: `markAsked` already covered it. */
  async answer(gtin: Gtin14, sizeMl: number, userId: string): Promise<void> {
    this.asked.add(gtin);
    this.queue = [...this.queue.filter((q) => !(q.gtin === gtin && q.userId === userId)), { gtin, sizeMl, userId }];
    this.emit();
    await this.save();
  }

  pending(): readonly QueuedSize[] {
    return this.queue;
  }

  /**
   * Sends this user's queued answers, oldest first, including any added while sending. Stops at
   * the first one that can't be sent yet. Other users' answers wait for them. Never throws.
   */
  flush(api: ApiClient, userId: string): Promise<void> {
    this.sending ??= this.send(api, userId).finally(() => {
      this.sending = null;
    });
    return this.sending;
  }

  private async send(api: ApiClient, userId: string): Promise<void> {
    const tried = new Set<QueuedSize>();
    for (;;) {
      const item = this.queue.find((q) => q.userId === userId && !tried.has(q));
      if (!item) return;
      tried.add(item);
      const body: SizeSuggestionRequest = { barcode: item.gtin, format: 'gtin14', sizeMl: item.sizeMl };
      try {
        await api.request('POST', '/suggestions/size', { body, auth: true });
      } catch (e) {
        // Offline, signed out or a server error: keep it queued for the next sync.
        if (!(e instanceof ApiFailure && PERMANENT.has(e.code))) return;
      }
      this.queue = this.queue.filter((q) => q !== item);
      await this.save();
    }
  }

  private async save(): Promise<void> {
    const data: Persisted = { asked: [...this.asked], queue: this.queue };
    await this.storage.set(KEY, JSON.stringify(data)).catch(() => undefined);
  }
}
