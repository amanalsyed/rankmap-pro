import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { business, isLead, launch } from './browser.mjs';

const MIAMI = { niche: 'Plumbers', location: 'Miami, Florida' };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let b: any;
beforeAll(async () => {
  b = await launch({ extensionDir: inject('extensionDir') });
  await b.signIn('lifetime');
  await b.send({ type: 'SET_ENRICHMENT_SETTINGS', settings: { enrichDuringScan: false } });
});
afterAll(() => b?.close());

const status = async () => (await b.state()).progress.status;
const waitFor = (wanted: string, ms?: number) => b.until(async () => (await status()) === wanted, `status ${wanted}`, ms);
const waitForLeads = (n: number) => b.until(async () => (await b.state()).results.length >= n, `${n} leads`);

describe('lead scan', () => {
  it('finds exactly the businesses without a website, and saves the session', async () => {
    expect(await b.send({ type: 'START_SCAN', params: { ...MIAMI, count: 8 } })).toMatchObject({ ok: true });
    await waitFor('complete');
    const state = await b.state();
    const expected = Array.from({ length: 8 }, (_, i) => business(MIAMI.location, i + 1)).filter(isLead);
    expect(state.results.map((r: any) => [r.name, r.address, r.phone])).toEqual(
      expected.map((e) => [e.name, e.address, e.phone])
    );
    expect(state.progress).toMatchObject({ checked: 8, withoutWebsite: expected.length });
    const { store } = await b.send({ type: 'LIST_SCAN_SESSIONS' });
    expect(store.sessions[0]).toMatchObject({ id: state.sessionId, status: 'complete' });
    expect(store.sessions[0].results).toHaveLength(expected.length);
  });

  it('refuses to start a second scan over a running one, without using quota', async () => {
    b.google.listings = 30;
    await b.send({ type: 'START_SCAN', params: { ...MIAMI, count: 30 } });
    await waitForLeads(1);
    const { sessionId } = await b.state();
    const used = async () => (await b.stack.db.query('SELECT SUM(scans_used)::int AS n FROM usage_counters'))[0].n;
    const before = await used();
    expect((await b.send({ type: 'START_SCAN', params: { ...MIAMI, count: 5 } })).ok).toBe(false);
    expect(await used()).toBe(before);
    expect((await b.state()).sessionId).toBe(sessionId);
  });

  it('pause holds, and resume still works after Chrome has put the worker to sleep', async () => {
    await b.send({ type: 'PAUSE_SCAN' });
    await sleep(1500); // the listing in progress may finish
    const held = (await b.state()).progress.checked;
    await sleep(1500);
    expect(await b.state()).toMatchObject({ progress: { status: 'paused', checked: held } });

    await b.stopWorker();
    await b.send({ type: 'RESUME_SCAN' });
    await b.until(async () => (await b.state()).progress.checked > held + 1, 'progress after resume', 8000);
    expect(await status()).toBe('scanning');
  });

  it('stop ends the scan for good and keeps what was found', async () => {
    await b.send({ type: 'STOP_SCAN' });
    expect(await status()).toBe('complete');
    await sleep(1500);
    const { checked } = (await b.state()).progress;
    await sleep(1500);
    const state = await b.state();
    expect(state.progress).toMatchObject({ status: 'complete', checked });
    expect(state.progress.message).toMatch(/stopped/i);
    expect(checked).toBeLessThan(30);
    expect(state.results.length).toBeGreaterThan(0);
  });

  it('closing the Maps tab ends the scan instead of leaving it stuck', async () => {
    await b.send({ type: 'START_SCAN', params: { ...MIAMI, count: 30 } });
    await waitForLeads(1);
    for (const tab of b.mapsTabs()) await tab.close();
    await waitFor('complete', 8000);
    expect((await b.state()).results.length).toBeGreaterThan(0);
  });

  it('reloading the Maps tab ends the scan instead of leaving it stuck', async () => {
    await b.send({ type: 'START_SCAN', params: { ...MIAMI, count: 30 } });
    await waitForLeads(1);
    await b.mapsTabs()[0].reload();
    await waitFor('complete', 10_000);
  });

  it('a scan with no listings reports an error once', async () => {
    b.google.empty.add('Nowhere');
    await b.send({ type: 'START_SCAN', params: { niche: 'Plumbers', location: 'Nowhere, Texas', count: 5 } });
    await waitFor('error', 50_000);
    await sleep(1000);
    expect(await status()).toBe('error');
  });

  it('rejects bad input without using quota or opening a tab', async () => {
    const before = b.google.requests.length;
    const used = async () => (await b.stack.db.query('SELECT SUM(scans_used)::int AS n FROM usage_counters'))[0].n;
    const quota = await used();
    for (const message of [
      { type: 'START_SCAN' },
      { type: 'START_SCAN', params: { niche: '  ', location: 'Miami', count: 5 } },
      { type: 'START_SCAN', params: { niche: 'x', location: '', count: 5 } },
      { type: 'START_BATCH_SCAN', niche: 'x', citiesText: ' \n , ', countPerCity: 5 },
      { type: 'START_BATCH_SCAN', niche: '', citiesText: 'Miami', countPerCity: 5 },
      { type: 'AUDIT_GBP', leadId: 'does-not-exist' },
      { type: 'STANDALONE_GBP_AUDIT', request: {} },
    ]) {
      expect(await b.send(message), JSON.stringify(message)).toMatchObject({ ok: false });
    }
    expect(await used()).toBe(quota);
    expect((await b.stack.db.query('SELECT SUM(audits_used)::int AS n FROM usage_counters'))[0].n).toBe(0);
    expect(b.google.requests.length).toBe(before);
  });
});
