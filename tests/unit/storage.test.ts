import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeChrome } from './chrome-storage';

let chrome: ReturnType<typeof fakeChrome>;
beforeEach(() => {
  chrome = fakeChrome();
  vi.resetModules();
});

it('sign-in storage keeps both of two values saved at the same time', async () => {
  const { chromeStorageAdapter: store, clearStoredSession } = await import('../../src/supabase/storage-adapter');
  await Promise.all([store.setItem('a', '1'), store.setItem('b', '2'), store.removeItem('c')]);
  expect([await store.getItem('a'), await store.getItem('b')]).toEqual(['1', '2']);
  void store.setItem('a', '3');
  await clearStoredSession();
  expect(await store.getItem('a')).toBeNull();
});

describe('history', () => {
  const load = () => import('../../src/storage/history-scope');
  it('moves with a free user who upgrades', async () => {
    const h = await load();
    await h.syncHistoryScopeWithAuth('u1', 'free');
    await h.writeScopedHistoryValue('scanState' as any, { results: [1] });
    await h.syncHistoryScopeWithAuth('u1', 'lifetime');
    expect(await h.readScopedHistoryValue('scanState' as any)).toEqual({ results: [1] });
  });
  it('is not shown to the next account on the same browser', async () => {
    const h = await load();
    await h.syncHistoryScopeWithAuth('u1', 'free');
    await h.writeScopedHistoryValue('scanState' as any, { results: [1] });
    await h.syncHistoryScopeWithAuth(null);
    await h.syncHistoryScopeWithAuth('u2', 'free');
    expect(await h.readScopedHistoryValue('scanState' as any)).toBeUndefined();
  });
  it('a scope set elsewhere is picked up at once', async () => {
    const h = await load();
    await h.syncHistoryScopeWithAuth('u1', 'lifetime');
    chrome.storage.local.data[h.ACTIVE_HISTORY_SCOPE_KEY] = 'u2';
    expect(await h.getActiveHistoryScope()).toBe('u2');
  });
});
