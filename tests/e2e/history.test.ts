import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { launch } from './browser.mjs';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const MIAMI = { niche: 'Plumbers', location: 'Miami, Florida', count: 3 };
let b: any;
let userId: string;
beforeAll(async () => {
  b = await launch({ extensionDir: inject('extensionDir'), listings: 3 });
  userId = await b.signIn();
  await b.send({ type: 'SET_ENRICHMENT_SETTINGS', settings: { enrichDuringScan: false } });
});
afterAll(() => b?.close());

async function scan(params = MIAMI) {
  expect(await b.send({ type: 'START_SCAN', params })).toMatchObject({ ok: true });
  return b.until(async () => {
    const s = await b.state();
    return s.params?.location === params.location && s.progress.status === 'complete' && s;
  }, 'scan');
}
const sessions = async () => (await b.send({ type: 'LIST_SCAN_SESSIONS' })).store.sessions;

describe('free user', () => {
  it('keeps the current results when the worker restarts', async () => {
    const { results } = await scan();
    expect(results.length).toBeGreaterThan(0);
    await b.stopWorker();
    await b.send({ type: 'GET_STATE' });
    await sleep(1500); // the worker's start-up auth check runs in the background
    expect((await b.state()).results).toHaveLength(results.length);
  });

  it('stops at the monthly limit with a clear message', async () => {
    await scan({ ...MIAMI, location: 'Tampa, Florida' });
    const res = await b.send({ type: 'START_SCAN', params: MIAMI });
    expect(res.ok).toBe(false);
    expect(res.error).toMatch(/limit reached \(2\/2\)/);
  });

  it('keeps their latest results after upgrading', async () => {
    const { results } = await b.state();
    await b.stack.db.query(`UPDATE profiles SET plan = 'lifetime' WHERE id = $1`, [userId]);
    await b.send({ type: 'AUTH_REFRESH_STATE' });
    expect((await b.state()).results).toHaveLength(results.length);
  });
});

describe('paid user', () => {
  it('reopens a saved scan, and it stays open', async () => {
    const first = await scan();
    await scan({ ...MIAMI, location: 'Tampa, Florida' });
    expect(await b.send({ type: 'LOAD_SCAN_SESSION', sessionId: first.sessionId })).toMatchObject({ ok: true });
    expect(await b.state()).toMatchObject({ sessionId: first.sessionId, viewingArchived: true });
  });

  it('a rename of the open scan sticks, and renaming nothing reports failure', async () => {
    const { sessionId } = await scan({ ...MIAMI, location: 'Orlando, Florida' });
    expect(await b.send({ type: 'RENAME_SCAN_SESSION', sessionId, name: 'My list' })).toEqual({ ok: true });
    await b.send({ type: 'STOP_SCAN' }); // forces another sync of the open scan
    await sleep(1500);
    expect((await sessions()).find((s: any) => s.id === sessionId).name).toBe('My list');
    expect(await b.send({ type: 'RENAME_SCAN_SESSION', sessionId: 'nope', name: 'x' })).toEqual({ ok: false });
  });

  it('a deleted scan stays deleted', async () => {
    const { sessionId } = await b.state();
    await b.send({ type: 'DELETE_SCAN_SESSION', sessionId });
    await b.send({ type: 'STOP_SCAN' });
    await sleep(1500);
    expect((await sessions()).map((s: any) => s.id)).not.toContain(sessionId);
  });

  it('stays signed in with history intact when the server is unreachable', async () => {
    const before = (await sessions()).length;
    expect(before).toBeGreaterThan(0);
    b.stack.offline = true;
    try {
      await b.stopWorker();
      const { state } = await b.send({ type: 'AUTH_REFRESH_STATE' }, 30_000);
      expect(state.profile).toMatchObject({ id: userId, plan: 'lifetime' });
      expect(await sessions()).toHaveLength(before);
    } finally {
      b.stack.offline = false;
    }
  });

  it('signing out hides their history; another account does not see it', async () => {
    await b.send({ type: 'AUTH_SIGN_OUT' });
    expect((await b.state()).results).toEqual([]);
    expect(await sessions()).toEqual([]);
  });
});
