import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { launch } from './browser.mjs';

let b: any;
beforeAll(async () => {
  b = await launch({ extensionDir: inject('extensionDir'), listings: 5 });
  await b.signIn('lifetime');
});
afterAll(() => b?.close());

const searches = () =>
  b.google.requests
    .filter((u: string) => u.includes('/maps/search/'))
    .map((u: string) => decodeURIComponent(u.split('/maps/search/')[1]).replace('Plumbers in ', ''));
const done = () =>
  b.until(async () => {
    const s = await b.state();
    return s.progress.status === 'complete' && !s.batchScan?.active && s;
  }, 'batch to finish', 55_000);

it('scans every city once, in order, and tags each lead with its city', async () => {
  await b.send({ type: 'SET_ENRICHMENT_SETTINGS', settings: { enrichDuringScan: false } });
  await b.send({
    type: 'START_BATCH_SCAN', niche: 'Plumbers', citiesText: 'Miami, Florida\nTampa, Florida\nOrlando, Florida', countPerCity: 5,
  });
  const state = await done();
  expect(searches()).toEqual(['Miami, Florida', 'Tampa, Florida', 'Orlando, Florida']);
  const perCity = state.results.reduce((acc: any, r: any) => ({ ...acc, [r.scanCity]: (acc[r.scanCity] ?? 0) + 1 }), {});
  expect(perCity).toEqual({ 'Miami, Florida': 3, 'Tampa, Florida': 3, 'Orlando, Florida': 3 });
  const { store } = await b.send({ type: 'LIST_SCAN_SESSIONS' });
  expect(store.sessions[0].params.location).toContain('Miami, Florida · Tampa');
});

it('enriches each lead once and still visits every city once', async () => {
  b.google.requests.length = 0;
  await b.send({
    type: 'SET_ENRICHMENT_SETTINGS',
    settings: {
      enrichDuringScan: true, searchDelayMs: 200, maxConcurrentSearches: 1,
      platforms: { facebook: true, instagram: false, linkedin: false, twitter: false, tiktok: false, email: true, owner: false,
        yelp: false, yellowpages: false, bbb: false, angi: false, thumbtack: false, manta: false, foursquare: false, mapquest: false },
    },
  });
  await b.send({ type: 'START_BATCH_SCAN', niche: 'Plumbers', citiesText: 'Miami, Florida\nTampa, Florida', countPerCity: 2 });
  const state = await done();
  expect(searches()).toEqual(['Miami, Florida', 'Tampa, Florida']);
  expect(state.results).toHaveLength(4);
  for (const lead of state.results) {
    expect(lead.enrichmentStatus).toBe('done');
    expect(lead.facebook).toContain('facebook.com/');
  }
  const queries = b.google.requests.filter((u: string) => u.includes('/search?')).map((u: string) => new URL(u).searchParams.get('q'));
  expect(new Set(queries).size).toBe(queries.length);
});
