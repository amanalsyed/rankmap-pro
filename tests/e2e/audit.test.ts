import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { launch, listingData } from './browser.mjs';

let b: any;
let maps: any;
let userId: string;
beforeAll(async () => {
  b = await launch({ extensionDir: inject('extensionDir'), listings: 3 });
  userId = await b.signIn('lifetime');
});
afterAll(() => b?.close());

const SEARCH = 'https://www.google.com/maps/search/Plumbers+in+Miami,+Florida/@25.7,-80.2,13z';
async function openMaps() {
  await maps?.close();
  maps = await b.context.newPage();
  await maps.goto(SEARCH);
  await maps.waitForSelector('[data-nwf-scan="quick"]');
  await maps.waitForSelector('.nwf-gbp-audit-btn');
}
const usage = async (column: string) =>
  Number((await b.stack.db.query(`SELECT COALESCE(SUM(${column}), 0) AS n FROM usage_counters WHERE user_id = $1`, [userId]))[0].n);

describe('GBP audit from a Maps listing', () => {
  const report = async (placeId: string) => {
    const page = await b.context.newPage();
    await page.goto(`chrome-extension://${b.extensionId}/src/audit/index.html?mode=standalone&placeId=${encodeURIComponent(placeId)}`);
    await page.locator('h1').waitFor();
    await new Promise((r) => setTimeout(r, 1000));
    const text = await page.locator('body').innerText();
    await page.close();
    return text;
  };
  const entry = async () => Object.values((await b.send({ type: 'GET_GBP_AUDIT_STORE' })).store.entries)[0] as any;

  it('audits the clicked business and charges once for a double click', async () => {
    await openMaps();
    await maps.evaluate(() => {
      const btn = document.querySelector<HTMLButtonElement>('.nwf-gbp-audit-btn')!;
      btn.click();
      btn.click();
    });
    const done = await b.until(async () => {
      const e = await entry();
      return e?.audit.status !== 'running' && e;
    }, 'audit', 80_000);
    expect(done.audit.status).toBe('done');
    expect(done.audit.score).toBeGreaterThan(0);
    const own = listingData(done.mapsUrl.match(/0x[0-9a-f]+:0x[0-9a-f]+/)[0]);
    expect(done.audit.snapshot).toMatchObject({ primaryCategory: own.category, knowledgeGraphId: own.mid });
    expect(await report(done.placeId)).toMatch(/GBP Optimization Score[\s\S]*Category 1/);
    expect(await usage('audits_used')).toBe(1);
    await b.until(() => b.context.pages().filter((p: any) => p.url().includes('/maps/place/')).length === 0, 'audit tab to close');
  }, 90_000);

  it('a page that can\'t be read ends in an error, not a spinner', async () => {
    b.google.brokenPlaces = true;
    const request = { placeId: 'ChIJbrokenbroken01', name: 'Broken Co', mapsUrl: 'https://www.google.com/maps/place/Broken', address: '', phone: '' };
    await b.send({ type: 'STANDALONE_GBP_AUDIT', request });
    const failed = await b.until(async () => {
      const e: any = Object.values((await b.send({ type: 'GET_GBP_AUDIT_STORE' })).store.entries).find((x: any) => x.name === 'Broken Co');
      return e && e.audit.status !== 'running' && e;
    }, 'failed audit', 110_000);
    expect(failed.audit).toMatchObject({ status: 'error' });
    expect(failed.audit.errorMessage).toBeTruthy();
    const shown = await report('ChIJbrokenbroken01');
    expect(shown).toContain("This audit didn't finish");
    expect(shown).not.toMatch(/\/100|No Website Found/);
    b.google.brokenPlaces = false;
  }, 120_000);
});
