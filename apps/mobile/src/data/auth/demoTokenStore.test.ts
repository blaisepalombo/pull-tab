import { memoryStorage } from '../storage';
import { StubAuthService } from './StubAuthService';
import { demoTokenStore } from './TokenStore';

describe('demoTokenStore (web demo, D-43)', () => {
  it('keeps the demo sign-in across a reload, so the demo collection is still there', async () => {
    const storage = memoryStorage();
    const before = new StubAuthService(demoTokenStore(storage), ['google']);
    await before.signIn('google');

    const afterReload = new StubAuthService(demoTokenStore(storage), ['google']);
    await afterReload.restore();
    expect(afterReload.getSnapshot()?.user.id).toBe('demo-user-google');
  });

  it('forgets the session on sign-out', async () => {
    const storage = memoryStorage();
    const store = demoTokenStore(storage);
    await store.set('{}');
    await store.clear();
    expect(await store.get()).toBeNull();
  });
});
