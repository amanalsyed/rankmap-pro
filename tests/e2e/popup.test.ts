import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { launch } from './browser.mjs';

let b: any;
let ui: any;
const errors: string[] = [];
const alerts: string[] = [];

beforeAll(async () => {
  b = await launch({ extensionDir: inject('extensionDir'), listings: 8 });
  await b.signIn('lifetime');
  await b.send({ type: 'SET_ENRICHMENT_SETTINGS', settings: { enrichDuringScan: false } });
});
afterAll(() => b?.close());

const openPopup = async () => {
  await ui?.close();
  ui = await b.context.newPage();
  ui.on('pageerror', (e: Error) => errors.push(e.message));
  ui.on('dialog', (d: any) => { alerts.push(d.message()); void d.accept(); });
  await ui.setViewportSize({ width: 780, height: 600 });
  await ui.goto(`chrome-extension://${b.extensionId}/src/popup/index.html`);
};
const button = (name: string | RegExp) => ui.getByRole('button', { name });
const shot = async (name: string) => {
  if (!process.env.SHOTS) return;
  await new Promise((r) => setTimeout(r, 400));
  await ui.screenshot({ path: `${process.env.SHOTS}/${name}.png` });
};
/** Text or buttons cut off by the fixed popup size. */
const overflowing = () =>
  ui.evaluate(async () => {
    await Promise.all(document.getAnimations().map((a) => a.finished)); // the sheet slides in
    return [...document.querySelectorAll<HTMLElement>('.popup button, .popup a, .popup input, .popup select, .scan-status')]
      .filter((el) => {
        const r = el.getBoundingClientRect();
        if (!r.width || el.closest('.lead-scroll')) return false;
        return r.left < 0 || r.right > 780 || r.top < 0 || r.bottom > innerHeight || el.scrollWidth > el.clientWidth + 2 || (el.matches('.scan-status') && el.scrollHeight > el.clientHeight + 1);
      })
      .map((el) => el.textContent || el.className);
  });

it('starts a scan from the form, and pauses, resumes and stops it', async () => {
  await openPopup();
  await ui.getByText('Your next clients are').waitFor();
  await shot('1-first-open');
  expect(await overflowing()).toEqual([]);

  await ui.getByLabel('Business type').fill('');
  expect(await button('Find leads').isDisabled()).toBe(true);
  await ui.getByLabel('Business type').fill('Plumbers');
  await ui.getByLabel('City', { exact: true }).fill('Miami, Florida');
  await ui.getByLabel('Businesses to check').fill('8');
  await ui.getByLabel('Businesses to check').press('Enter');

  await ui.getByText('Scanning Google Maps').waitFor();
  expect(await ui.getByLabel('Business type').isVisible()).toBe(false);
  await button('Pause').click();
  await ui.getByText('Paused').waitFor();
  expect((await b.state()).progress.status).toBe('paused');
  await shot('2-paused');
  expect(await overflowing()).toEqual([]);
  await button('Resume').click();
  await ui.getByText('Scanning Google Maps').waitFor();
  await button('Stop').click();
  await ui.getByText('Scan stopped').waitFor();
  expect((await b.state()).progress.status).toBe('complete');
});

it('shows the leads, filters them and opens one', async () => {
  await b.send({ type: 'START_SCAN', params: { niche: 'Plumbers', location: 'Miami, Florida', count: 8 } });
  const done = await b.until(async () => {
    const s = await b.state();
    return s.progress.status === 'complete' && s.results.length > 1 && s;
  }, 'scan');
  const total = done.results.length;
  await ui.getByRole('heading', { name: `${total} leads` }).waitFor();
  expect(await ui.locator('.lead-row').count()).toBe(total);
  expect(await ui.getByRole('progressbar').getAttribute('aria-valuenow')).toBe(String(done.progress.checked));
  await shot('3-leads');
  expect(await overflowing()).toEqual([]);

  await button('Email').click();
  await ui.getByText('No leads match these filters.').waitFor();
  await button('Clear filters').click();
  await ui.getByLabel('Sort leads').selectOption('name');
  const names = await ui.locator('.lead-text strong').allTextContents(); // innerText is empty until a row is drawn
  expect(names).toHaveLength(total);
  expect(names).toEqual([...names].sort((x, y) => x.localeCompare(y)));

  const lead = done.results.find((l: any) => l.name === names.at(-1));
  await ui.locator('.lead-row').last().click();
  const sheet = ui.getByRole('region', { name: `Details for ${lead.name}` });
  await sheet.waitFor();
  expect(await sheet.innerText()).toContain(lead.phone);
  expect(await sheet.getByRole('link', { name: 'Open in Maps' }).getAttribute('href')).toBe(lead.mapsUrl);
  // The chosen row stays visible above the sheet.
  const [row, panel] = [await ui.locator('.lead-row').last().boundingBox(), await sheet.boundingBox()];
  expect(row.y + row.height).toBeLessThanOrEqual(panel.y + 1);
  await ui.keyboard.press('Escape');
  expect(await sheet.count()).toBe(0);
  expect(await ui.locator('.lead-row').last().evaluate((el: Element) => el === document.activeElement)).toBe(true);
});

it('shows every contact detail and audit option of a lead', async () => {
  const key = Object.keys(await b.storage()).find((k) => k.startsWith('scanState') && !k.endsWith('lock'))!;
  const stored = (await b.storage(key))[key];
  const link = 'https://example.com/x';
  Object.assign(stored.results[0], {
    name: 'A Very Long Business Name That Goes On And On Plumbing & Drain Services of South Florida',
    emails: [{ address: 'office@bayline.example', confidence: 'verified' }, { address: 'a.very.long.address@bayline-plumbing.example', confidence: 'likely' }],
    ownerName: 'Rosa Delgado', ownerTitle: 'Founder', ownerLinkedIn: link, enrichmentStatus: 'done', mapsRank: 2, scanCity: 'Miami, Florida',
    facebook: link, instagram: link, linkedin: link, twitter: link, tiktok: link, yelp: link, yellowpages: link,
    bbb: link, angi: link, thumbtack: link, manta: link, foursquare: link, mapquest: link,
    gbpAudit: { status: 'done', auditedAt: '2026-01-02T00:00:00Z', score: 42, snapshot: {}, critical: [], needsImprovement: [], good: [], linkGroups: [] },
  });
  await b.setStorage({ [key]: stored });
  await openPopup();
  await ui.locator('.lead-row', { hasText: 'A Very Long' }).click();
  const sheet = ui.locator('.sheet');
  const text = await sheet.innerText();
  for (const part of ['Verified', 'Likely', 'Rosa Delgado (Founder)', 'MapQuest', 'Yellow Pages', 'Audit 42/100', 'may be outdated', 'Refresh audit']) {
    expect(text).toContain(part);
  }
  await shot('4-lead');
  expect(await overflowing()).toEqual([]);

  await button('Export report').click();
  const menu = await ui.locator('.export-menu').boundingBox();
  await shot('5-export-menu');
  expect(menu.y).toBeGreaterThanOrEqual(0);
  expect(menu.y + menu.height).toBeLessThanOrEqual(600);
  expect(menu.x + menu.width).toBeLessThanOrEqual(780);
});

it('offers saved scans and the way back when planning the next scan', async () => {
  await button('Close details').click();
  await button('New scan').click();
  await ui.getByText('Recent scans').waitFor();
  await shot('6-new-scan');
  expect(await ui.locator('.welcome li').count()).toBeGreaterThan(0);
  expect(await overflowing()).toEqual([]);
  await button(/^Back to your/).click();
  await ui.locator('.lead-row').first().waitFor();
});

it('runs several cities and shows which one is being scanned', async () => {
  await button('New scan').click();
  await button('Several cities').click();
  await ui.getByLabel(/Cities, one per line/).fill('Tampa, Florida\nOrlando, Florida');
  await shot('7-several-cities');
  expect(await overflowing()).toEqual([]);
  // A small laptop screen leaves Chrome less height for the popup.
  await ui.setViewportSize({ width: 780, height: 480 });
  await button('Scan 2 cities').scrollIntoViewIfNeeded();
  const [find, nav] = [await button('Scan 2 cities').boundingBox(), await button('Dashboard').boundingBox()];
  expect(find.y + find.height).toBeLessThanOrEqual(nav.y);
  expect(nav.y + nav.height).toBeLessThanOrEqual(480);
  await shot('7b-small-screen');
  await ui.setViewportSize({ width: 780, height: 600 });
  await button('Scan 2 cities').click();
  await ui.getByText('City 1 of 2: Tampa, Florida').waitFor();
  await shot('8-batch');
  expect(await overflowing()).toEqual([]);
  await b.until(async () => (await b.state()).progress.status === 'complete', 'batch');
  await ui.getByText('Scan finished').waitFor();
  expect(await ui.locator('.lead-text span', { hasText: 'Orlando, Florida' }).count()).toBeGreaterThan(0);
});

it('says why an audit could not start, and offers free accounts the upgrade', async () => {
  const { state } = await b.send({ type: 'AUTH_GET_STATE' });
  await b.stack.db.query("UPDATE profiles SET plan = 'free' WHERE id = $1", [state.profile.id]);
  await b.stack.db.query('UPDATE usage_counters SET scans_used = 0 WHERE user_id = $1', [state.profile.id]);
  await b.send({ type: 'AUTH_REFRESH_STATE' });
  const params = { niche: 'Plumbers', location: 'Miami, Florida', count: 8 };
  expect(await b.send({ type: 'START_SCAN', params })).toMatchObject({ ok: true });
  await b.until(async () => (await b.state()).progress.status === 'complete', 'scan');
  await openPopup();
  await ui.locator('.lead-row').first().click();
  await button('Unlock all sources').waitFor();
  await b.stack.db.query('UPDATE usage_counters SET audits_used = 999 WHERE user_id = $1', [state.profile.id]);
  await button('Audit profile').click();
  await ui.getByRole('alert').waitFor();
  expect(await ui.getByRole('alert').innerText()).toMatch(/audit/i);
  await shot('9-audit-limit');
});

it('fits the account and admin buttons for the owner', async () => {
  const key = 'nwf_user_state';
  const user = (await b.storage(key))[key];
  // Display only: the admin page itself checks with the server.
  await ui.addInitScript((u: any) => {
    const send = chrome.runtime.sendMessage.bind(chrome.runtime);
    chrome.runtime.sendMessage = (async (m: any) => (/^AUTH_/.test(m.type) ? { ok: true, state: u } : send(m))) as any;
  }, { ...user, profile: { ...user.profile, email: 'owner@example.com', is_super_admin: true } });
  await ui.reload();
  await button('Admin').waitFor();
  await button('Account, owner@example.com').waitFor();
  await shot('10-owner');
  expect(await overflowing()).toEqual([]);
});

it('had no page errors', () => {
  expect(errors).toEqual([]);
  expect(alerts).toEqual([]);
});
