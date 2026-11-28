import { Emitter, type KeyValueStorage } from '../data/storage';
import { planReminder, reminderText, REMINDER_TIMING, type ReminderTiming } from './schedule';

const KEY = 'ratingReminders:v1';
/** Fire times are kept this long after firing, so the daily cap still counts them. */
const KEEP_FIRED_MS = 2 * 24 * 60 * 60 * 1000;

/** The phone's notification system, behind a small interface so the rules test without it. */
export interface Notifier {
  /** Asks the OS once; true when allowed. */
  requestPermission(): Promise<boolean>;
  schedule(at: Date, text: { title: string; body: string }, clientLogId: string): Promise<string>;
  cancel(notificationId: string): Promise<void>;
}

export interface ScheduledReminder {
  clientLogId: string;
  notificationId: string;
  fireAt: string;
}

interface Persisted {
  /** Null until the user has been asked. */
  enabled: boolean | null;
  scheduled: ScheduledReminder[];
}

export interface ReminderSnapshot {
  loaded: boolean;
  enabled: boolean | null;
}

/**
 * Local reminders to rate a log (D-35, #38). On by default (D-36): the first log asks the phone, and
 * switchable in Profile. One reminder per log, about an hour later, never in quiet hours, at most a
 * couple a day, and cancelled when the log is rated first. Nothing leaves the phone.
 */
export class ReminderStore extends Emitter {
  private state: Persisted = { enabled: null, scheduled: [] };
  private snapshot: ReminderSnapshot = { loaded: false, enabled: null };

  constructor(
    private readonly storage: KeyValueStorage,
    private readonly notifier: Notifier | null,
    private readonly timing: ReminderTiming = REMINDER_TIMING,
  ) {
    super();
  }

  getSnapshot = (): ReminderSnapshot => this.snapshot;

  /** False where local notifications don't work (web). */
  get available(): boolean {
    return !!this.notifier;
  }

  /** True when reminders can work here and the user hasn't been asked yet. */
  shouldAsk(): boolean {
    return this.available && this.snapshot.loaded && this.state.enabled === null;
  }

  async load(): Promise<void> {
    const raw = await this.storage.get(KEY).catch(() => null);
    try {
      const saved = raw ? (JSON.parse(raw) as Partial<Persisted>) : null;
      const enabled = saved?.enabled === true || saved?.enabled === false ? saved.enabled : null;
      const scheduled = Array.isArray(saved?.scheduled)
        ? saved.scheduled.filter((r) => r && typeof r.clientLogId === 'string' && typeof r.notificationId === 'string' && typeof r.fireAt === 'string')
        : [];
      this.state = { enabled, scheduled };
    } catch {
      await this.storage.remove(KEY).catch(() => undefined);
    }
    this.publish(true);
  }

  /** The user said yes (in context or in Profile): asks the OS. Returns whether reminders are on. */
  enable(): Promise<boolean> {
    // Single-flight: two quick Adds never ask the phone twice.
    this.enabling ??= this.askPhone().finally(() => {
      this.enabling = null;
    });
    return this.enabling;
  }

  private enabling: Promise<boolean> | null = null;

  private async askPhone(): Promise<boolean> {
    const allowed = (await this.notifier?.requestPermission().catch(() => false)) ?? false;
    this.state = { ...this.state, enabled: allowed };
    await this.save();
    this.publish(true);
    return allowed;
  }

  /** The user said no, or switched it off: cancels every pending reminder. */
  async disable(now: Date): Promise<void> {
    for (const r of this.pendingAt(now)) await this.notifier?.cancel(r.notificationId).catch(() => undefined);
    this.state = { enabled: false, scheduled: this.state.scheduled.filter((r) => Date.parse(r.fireAt) <= now.getTime()) };
    await this.save();
    this.publish(true);
  }

  /** A log with no rating was made: plans its one reminder, if reminders are on and the day allows. */
  async onLogged(clientLogId: string, loggedAt: Date, flavor: string | undefined, now: Date): Promise<void> {
    if (!this.notifier || this.state.enabled !== true) return;
    if (this.state.scheduled.some((r) => r.clientLogId === clientLogId)) return;
    this.prune(now);
    const at = planReminder(
      loggedAt,
      this.state.scheduled.map((r) => new Date(r.fireAt)),
      this.timing,
    );
    if (!at || at.getTime() <= now.getTime()) return;
    const notificationId = await this.notifier.schedule(at, reminderText(flavor), clientLogId).catch(() => null);
    if (!notificationId) return;
    this.state = { ...this.state, scheduled: [...this.state.scheduled, { clientLogId, notificationId, fireAt: at.toISOString() }] };
    await this.save();
  }

  /**
   * Cancels pending reminders whose log no longer needs one: rated (here or, once synced, on
   * another phone), refused by the server, or belonging to an account that isn't signed in.
   */
  async cancelWhere(shouldCancel: (clientLogId: string) => boolean, now: Date): Promise<void> {
    const rated = this.pendingAt(now).filter((r) => shouldCancel(r.clientLogId));
    if (rated.length === 0) return;
    for (const r of rated) await this.notifier?.cancel(r.notificationId).catch(() => undefined);
    // A reminder that never fires doesn't count toward the day's cap.
    this.state = { ...this.state, scheduled: this.state.scheduled.filter((r) => !rated.includes(r)) };
    await this.save();
  }

  /** Reminders still to fire. */
  pendingAt(now: Date): ScheduledReminder[] {
    return this.state.scheduled.filter((r) => Date.parse(r.fireAt) > now.getTime());
  }

  private prune(now: Date): void {
    this.state = { ...this.state, scheduled: this.state.scheduled.filter((r) => Date.parse(r.fireAt) > now.getTime() - KEEP_FIRED_MS) };
  }

  private async save(): Promise<void> {
    await this.storage.set(KEY, JSON.stringify(this.state)).catch(() => undefined);
  }

  private publish(loaded: boolean): void {
    this.snapshot = { loaded, enabled: this.state.enabled };
    this.emit();
  }
}
