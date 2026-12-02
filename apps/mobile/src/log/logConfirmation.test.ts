import { confirmationText, LogConfirmationStore } from './logConfirmation';

jest.mock('expo-haptics', () => ({ impactAsync: jest.fn(), ImpactFeedbackStyle: { Light: 'light' } }));

describe('confirmationText (D-41)', () => {
  it('says new the first time, "Saved" after that, and a joined pending drink plainly', () => {
    expect(confirmationText('added')).toBe('New to your collection');
    expect(confirmationText('saved')).toBe('Saved');
    expect(confirmationText('joined')).toBe('Someone added this one already');
  });

  it('never says "logged", never counts and never exclaims (D-12, D-18)', () => {
    const text = (['added', 'saved', 'joined'] as const).map(confirmationText).join(' ');
    expect(text).not.toMatch(/logged|\d|!/i);
  });
});

describe('LogConfirmationStore', () => {
  const base = { clientLogId: 'a', kind: 'added' as const, askSizeFor: null };

  it('holds one confirmation, a new one replacing the last', () => {
    const store = new LogConfirmationStore();
    store.show({ ...base, drinkId: 'd1' });
    store.show({ ...base, drinkId: 'd2', clientLogId: 'b' });
    expect(store.getSnapshot()).toMatchObject({ drinkId: 'd2', clientLogId: 'b' });
  });

  it('clears only the confirmation it names, so an old timer or page never clears a newer one', () => {
    const store = new LogConfirmationStore();
    store.show({ ...base, drinkId: 'd1' });
    const first = store.getSnapshot()!.id;
    store.show({ ...base, drinkId: 'd2' });
    store.clear({ id: first });
    store.clear({ drinkId: 'd1' });
    expect(store.getSnapshot()?.drinkId).toBe('d2');
    store.clear({ drinkId: 'd2' });
    expect(store.getSnapshot()).toBeNull();
  });
});
