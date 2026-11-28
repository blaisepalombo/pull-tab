import { memoryStorage } from '../data/storage';
import { ReminderStore, type Notifier } from './ReminderStore';
import { planReminder, reminderText, reminderTiming, REMINDER_TIMING } from './schedule';

/** Local times on 27 Nov 2026, so quiet hours are tested in the phone's own time zone. */
const at = (h: number, m = 0, day = 27) => new Date(2026, 10, day, h, m);

describe('planReminder (#38)', () => {
  it('reminds about an hour after the log', () => {
    expect(planReminder(at(14, 10), [])).toEqual(at(15, 10));
  });

  it('never in quiet hours: a late-evening log is reminded at 9am the next day', () => {
    expect(planReminder(at(21, 30), [])).toEqual(at(9, 0, 28));
    expect(planReminder(at(23, 50), [])).toEqual(at(9, 0, 28));
  });

  it('a log in the small hours is reminded at 9am the same day', () => {
    expect(planReminder(at(2, 0), [])).toEqual(at(9, 0));
    expect(planReminder(at(6, 30), [])).toEqual(at(9, 0));
    expect(planReminder(at(7, 30), [])).toEqual(at(8, 30));
  });

  it('the edges: 9:00pm lands at 10:00pm (quiet), 6:59am lands at 7:59am (quiet), 7:00am lands at 8:00am', () => {
    expect(planReminder(at(21, 0), [])).toEqual(at(9, 0, 28));
    expect(planReminder(at(6, 59), [])).toEqual(at(9, 0));
    expect(planReminder(at(7, 0), [])).toEqual(at(8, 0));
  });

  it('at most two a day; the next log that day gets none', () => {
    expect(planReminder(at(16, 0), [at(10, 0), at(12, 0)])).toBeNull();
    expect(planReminder(at(16, 0), [at(10, 0)])).toEqual(at(17, 0));
  });

  it('counts the cap on the day the reminder lands, after a quiet-hours move', () => {
    expect(planReminder(at(22, 30), [at(9, 0, 28), at(11, 0, 28)])).toBeNull();
    expect(planReminder(at(22, 30), [at(10, 0), at(12, 0)])).toEqual(at(9, 0, 28));
  });

  it('asks for an opinion, never for another drink (D-12)', () => {
    const { title, body } = reminderText('Cedar Lime');
    expect(title).toBe('How was the Cedar Lime?');
    expect(`${title} ${body}`).not.toMatch(/another|again|more|next|grab|drink/i);
    expect(reminderText(undefined).title).toBe('How was it?');
  });

  it('only a dev build may shorten the delay', () => {
    expect(reminderTiming({ dev: true, delayMin: '1' }).delayMin).toBe(1);
    expect(reminderTiming({ dev: false, delayMin: '1' }).delayMin).toBe(REMINDER_TIMING.delayMin);
    expect(reminderTiming({ dev: true, delayMin: 'soon' }).delayMin).toBe(REMINDER_TIMING.delayMin);
    expect(reminderTiming({ dev: true, delayMin: undefined }).delayMin).toBe(60);
  });
});

function fakeNotifier(allowed = true) {
  const scheduled = new Map<string, { at: Date; title: string; clientLogId: string }>();
  let n = 0;
  const notifier: Notifier = {
    requestPermission: jest.fn(async () => allowed),
    schedule: jest.fn(async (when, text, clientLogId) => {
      const id = `n${++n}`;
      scheduled.set(id, { at: when, title: text.title, clientLogId });
      return id;
    }),
    cancel: jest.fn(async (id) => {
      scheduled.delete(id);
    }),
  };
  return { notifier, scheduled };
}

async function storeWith(allowed = true, storage = memoryStorage()) {
  const fake = fakeNotifier(allowed);
  const store = new ReminderStore(storage, fake.notifier);
  await store.load();
  return { store, ...fake, storage };
}

describe('ReminderStore (#38)', () => {
  it('asks once, and does nothing until the user says yes', async () => {
    const { store, scheduled } = await storeWith();
    expect(store.shouldAsk()).toBe(true);
    await store.onLogged('log-1', at(14), 'Cedar Lime', at(14));
    expect(scheduled.size).toBe(0);
    expect(await store.enable()).toBe(true);
    expect(store.shouldAsk()).toBe(false);
    await store.onLogged('log-1', at(14), 'Cedar Lime', at(14));
    expect([...scheduled.values()]).toEqual([{ at: at(15), title: 'How was the Cedar Lime?', clientLogId: 'log-1' }]);
  });

  it('is never offered where notifications do not work (web)', async () => {
    const store = new ReminderStore(memoryStorage(), null);
    await store.load();
    expect(store.shouldAsk()).toBe(false);
    expect(store.available).toBe(false);
  });

  it('stays off when the OS says no', async () => {
    const { store, scheduled } = await storeWith(false);
    expect(await store.enable()).toBe(false);
    await store.onLogged('log-1', at(14), 'x', at(14));
    expect(scheduled.size).toBe(0);
    expect(store.getSnapshot().enabled).toBe(false);
  });

  it('one reminder per log', async () => {
    const { store, scheduled } = await storeWith();
    await store.enable();
    await store.onLogged('log-1', at(14), 'x', at(14));
    await store.onLogged('log-1', at(14), 'x', at(14, 1));
    expect(scheduled.size).toBe(1);
  });

  it('keeps to two a day across logs', async () => {
    const { store, scheduled } = await storeWith();
    await store.enable();
    for (const [i, h] of [10, 12, 14].entries()) await store.onLogged(`log-${i}`, at(h), 'x', at(h));
    expect(scheduled.size).toBe(2);
  });

  it('cancels the reminder when the log is rated before it fires, and that one no longer counts', async () => {
    const { store, scheduled, notifier } = await storeWith();
    await store.enable();
    await store.onLogged('log-1', at(10), 'x', at(10));
    await store.onLogged('log-2', at(11), 'x', at(11));
    await store.cancelWhere((id) => id === 'log-1', at(10, 30));
    expect(notifier.cancel).toHaveBeenCalledWith('n1');
    expect([...scheduled.values()].map((s) => s.clientLogId)).toEqual(['log-2']);
    await store.onLogged('log-3', at(13), 'x', at(13));
    expect(scheduled.size).toBe(2);
  });

  it('cancels everything a sign-out or account switch leaves behind (the services rule)', async () => {
    const { store, scheduled } = await storeWith();
    await store.enable();
    await store.onLogged('log-a', at(10), 'x', at(10));
    const userId: string | null = null;
    const logs = new Map<string, { rating: number | null }>();
    await store.cancelWhere((id) => !userId || !logs.has(id) || logs.get(id)?.rating != null, at(10, 10));
    expect(scheduled.size).toBe(0);
  });

  it('leaves a reminder that already fired alone', async () => {
    const { store, notifier } = await storeWith();
    await store.enable();
    await store.onLogged('log-1', at(10), 'x', at(10));
    await store.cancelWhere(() => true, at(12));
    expect(notifier.cancel).not.toHaveBeenCalled();
  });

  it('turning it off cancels every pending reminder', async () => {
    const { store, scheduled } = await storeWith();
    await store.enable();
    await store.onLogged('log-1', at(10), 'x', at(10));
    await store.onLogged('log-2', at(11), 'x', at(11));
    await store.disable(at(10, 30));
    expect(scheduled.size).toBe(0);
    await store.onLogged('log-3', at(12), 'x', at(12));
    expect(scheduled.size).toBe(0);
  });

  it('remembers the choice and the day count across restarts', async () => {
    const storage = memoryStorage();
    const first = await storeWith(true, storage);
    await first.store.enable();
    await first.store.onLogged('log-1', at(10), 'x', at(10));
    await first.store.onLogged('log-2', at(11), 'x', at(11));
    const again = await storeWith(true, storage);
    expect(again.store.getSnapshot().enabled).toBe(true);
    expect(again.store.shouldAsk()).toBe(false);
    await again.store.onLogged('log-3', at(12), 'x', at(12));
    expect(again.scheduled.size).toBe(0);
  });

  it('drops a corrupt save and asks again', async () => {
    const storage = memoryStorage({ 'ratingReminders:v1': '{nope' });
    const { store } = await storeWith(true, storage);
    expect(store.shouldAsk()).toBe(true);
  });
});
