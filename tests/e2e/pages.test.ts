import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { launch } from './browser.mjs';

let b: any;
beforeAll(async () => {
  b = await launch({ extensionDir: inject('extensionDir'), listings: 4 });
  await b.signIn('lifetime');
  await b.send({ type: 'SET_ENRICHMENT_SETTINGS', settings: { enrichDuringScan: false } });
  await b.send({ type: 'START_SCAN', params: { niche: 'Plumbers', location: 'Miami, Florida', count: 4 } });
  await b.until(async () => (await b.state()).progress.status === 'complete', 'scan');
});
afterAll(() => b?.close());

it.each([
  ['popup', /Miami Plumbing/],
  ['results', /Miami Plumbing/],
  ['dashboard', /RankMap/],
  ['history', /Plumbers/],
  ['settings', /Lifetime/],
  ['local-scan', /./],
  ['rank-check', /rank/i],
])('%s page shows its data without errors', async (path, text) => {
  const page = await b.context.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e: Error) => errors.push(e.message));
  await page.goto(`chrome-extension://${b.extensionId}/src/${path}/index.html`);
  await b.until(async () => text.test(await page.locator('body').innerText()), `${path} content`, 10_000);
  await new Promise((r) => setTimeout(r, 1000));
  expect(errors).toEqual([]);
  expect((await page.locator('#root').innerHTML()).length).toBeGreaterThan(50);
  await page.close();
});

it('saved history can grow past 10 MB', async () => {
  await b.setStorage({ big: 'x'.repeat(12_000_000) });
  expect((await b.storage('big')).big).toHaveLength(12_000_000);
});
