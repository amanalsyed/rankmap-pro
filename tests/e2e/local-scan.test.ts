import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { launch, listingData } from './browser.mjs';

let b: any;
let maps: any;
beforeAll(async () => {
  b = await launch({ extensionDir: inject('extensionDir'), listings: 2 });
  await b.signIn('lifetime');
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
const scans = async () => (await b.send({ type: 'LIST_LOCAL_SCANS' })).sessions;

describe('Local Scan', () => {
  it('a double click on Quick Scan makes one report', async () => {
    await openMaps();
    await maps.evaluate(() => {
      const btn = document.querySelector<HTMLButtonElement>('[data-nwf-scan="quick"]')!;
      btn.click();
      btn.click();
    });
    await b.until(async () => (await scans()).length > 0, 'quick scan');
    await new Promise((r) => setTimeout(r, 1500));
    const all = await scans();
    expect(all).toHaveLength(1);
    expect(all[0]).toMatchObject({ mode: 'quick' });
    expect(all[0].businesses).toHaveLength(2);
  });

  it('Deep Scan gives each business its own details, not its neighbour\'s', async () => {
    await openMaps();
    await maps.click('[data-nwf-scan="deep"]');
    const deep = await b.until(async () => (await scans()).find((s: any) => s.mode === 'deep'), 'deep scan', 80_000);
    expect(deep.businesses.map((x: any) => x.scrapeError)).toEqual([undefined, undefined]);
    for (const [index, found] of deep.businesses.entries()) {
      const hexFid = found.mapsUrl.match(/0x[0-9a-f]+:0x[0-9a-f]+/)[0];
      const own = listingData(hexFid);
      expect(found).toMatchObject({
        address: `${101 + index} Main Street, Miami, Florida`,
        hexFid,
        primaryCategory: own.category,
        knowledgeGraphId: own.mid,
        businessProfileId: own.profileId,
      });
      expect(found.hours).toContain(`Monday, ${index + 2} AM`);
    }
  }, 90_000);
});
