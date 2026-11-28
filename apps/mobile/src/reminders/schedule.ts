/**
 * When to remind someone to rate a log (D-35, #38). Pure, so the rules are unit-tested: about an
 * hour after the log, never in quiet hours, and no more than a couple a day.
 */

export interface ReminderTiming {
  /** How long after a log to ask, so it lands after the can has been drunk. */
  delayMin: number;
  /** Quiet hours, local time: from `quietStartHour` (inclusive) to `quietEndHour` (exclusive). */
  quietStartHour: number;
  quietEndHour: number;
  /** A reminder that would land in quiet hours moves to this hour instead. */
  moveToHour: number;
  /** Rating reminders per local day, at most. Logs beyond it get none. */
  dailyCap: number;
}

/** The owner's values (2026-11-27): 60 min, quiet 10pm–8am moved to 9am, two a day. */
export const REMINDER_TIMING: ReminderTiming = { delayMin: 60, quietStartHour: 22, quietEndHour: 8, moveToHour: 9, dailyCap: 2 };

/**
 * Dev builds only: `EXPO_PUBLIC_REMINDER_DELAY_MIN=1` in apps/mobile/.env.local makes a reminder
 * fire a minute after the log, for testing on a phone. Release builds always use the real delay.
 */
export function reminderTiming(env: { delayMin?: string | undefined; dev: boolean }): ReminderTiming {
  const override = env.dev ? Number(env.delayMin) : NaN;
  return Number.isFinite(override) && override > 0 ? { ...REMINDER_TIMING, delayMin: override } : REMINDER_TIMING;
}

const MINUTE_MS = 60_000;

function inQuietHours(at: Date, t: ReminderTiming): boolean {
  const h = at.getHours();
  return t.quietStartHour > t.quietEndHour ? h >= t.quietStartHour || h < t.quietEndHour : h >= t.quietStartHour && h < t.quietEndHour;
}

const sameLocalDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

/**
 * The time to remind about a log made at `loggedAt`, or null when the day's cap is reached.
 * `scheduled` holds the fire times of reminders already planned (past or pending).
 */
export function planReminder(loggedAt: Date, scheduled: readonly Date[], t: ReminderTiming = REMINDER_TIMING): Date | null {
  let at = new Date(loggedAt.getTime() + t.delayMin * MINUTE_MS);
  if (inQuietHours(at, t)) {
    const moved = new Date(at);
    // Late evening moves to the next morning; the small hours move to this morning.
    if (at.getHours() >= t.quietStartHour) moved.setDate(moved.getDate() + 1);
    moved.setHours(t.moveToHour, 0, 0, 0);
    at = moved;
  }
  const sameDay = scheduled.filter((d) => sameLocalDay(d, at)).length;
  return sameDay >= t.dailyCap ? null : at;
}

/** The notification's text: an opinion asked for, never a nudge to drink more (D-12, D-18). */
export function reminderText(flavor: string | undefined): { title: string; body: string } {
  return { title: flavor ? `How was the ${flavor}?` : 'How was it?', body: 'Rate it while you remember.' };
}
