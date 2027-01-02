import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { launch } from './browser.mjs';

// Every full-page screen with real data: it works, nothing is cut off, and it has no script errors.
// SHOTS=dir also saves a picture of each screen.
let b: any;
let page: any;
const errors: string[] = [];
const SHOTS = process.env.SHOTS;

const open = async (path: string, width = 1280, height = 800) => {
  await page?.close();
  page = await b.context.newPage();
  page.on('pageerror', (e: Error) => errors.push(`${path}: ${e.message}`));
  page.on('dialog', (d: any) => void d.accept());
  await page.setViewportSize({ width, height });
  await page.goto(`chrome-extension://${b.extensionId}/src/${path}`);
};
const button = (name: string | RegExp) => page.getByRole('button', { name });
const look = async (name: string) => {
  await new Promise((r) => setTimeout(r, 500));
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });
  expect(await cutOff(), name).toEqual([]);
  expect(errors).toEqual([]);
};
/** Controls and headings that run out of the window or out of their own box. */
const cutOff = () =>
  page.evaluate(() => {
    const wide = document.documentElement.scrollWidth > innerWidth ? [`page is ${document.documentElement.scrollWidth} wide`] : [];
    const bad = [...document.querySelectorAll<HTMLElement>('button, a, input, select, h1, h2, h3, dt, dd')].filter((el) => {
      const r = el.getBoundingClientRect();
      if (!r.width || el.closest('.lead-table, .local-scan-table-wrap, .leaflet-container, .rail-links, .sr-only, .sheet-facts')) return false;
      return r.left < 0 || r.right > innerWidth + 1 || (!el.matches('select') && el.scrollWidth > el.clientWidth + 2 && getComputedStyle(el).display !== 'inline');
    });
    return [...wide, ...bad.map((el) => `${el.tagName} ${el.textContent || el.className}`)];
  });

let leadId: string;
let localScans: any[];
beforeAll(async () => {
  b = await launch({ extensionDir: inject('extensionDir'), listings: 8 });
  await b.signIn('lifetime');
  await b.stack.db.query("UPDATE profiles SET email = 'owner@example.test'");
  await b.send({ type: 'AUTH_REFRESH_STATE' });
  for (const niche of ['Roofers', 'Plumbers']) {
    await b.send({ type: 'START_SCAN', params: { niche, location: 'Miami, Florida', count: 8 } });
    await b.until(async () => {
      const s = await b.state();
      return s.params?.niche === niche && s.progress.status === 'complete';
    }, niche, 80_000);
  }
  leadId = (await b.state()).results[0].id;

  const maps = await b.context.newPage();
  for (const mode of ['quick', 'deep']) {
    await maps.goto(`https://www.google.com/maps/search/${mode === 'deep' ? 'Plumbers' : 'Roofers'}+in+Miami,+Florida/@25.7,-80.2,13z`);
    await maps.waitForSelector(`[data-nwf-scan="${mode}"]`);
    await maps.waitForSelector('.nwf-gbp-audit-btn');
    await maps.click(`[data-nwf-scan="${mode}"]`);
    await b.until(async () => {
      localScans = (await b.send({ type: 'LIST_LOCAL_SCANS' })).sessions;
      return localScans.find((s: any) => s.mode === mode);
    }, `${mode} scan`, 110_000);
  }
  await maps.close();
}, 300_000);
afterAll(() => b?.close());

it('leads: open details, audit, filter and export', async () => {
  await open('results/index.html');
  await page.getByRole('heading', { name: /^\d+ leads$/ }).waitFor();
  await look('leads');

  const first = page.locator('tbody tr').first();
  const name = await first.locator('.col-name button').textContent();
  await first.locator('.col-name button').click();
  const details = page.getByRole('region', { name: `Details for ${name}` });
  await details.getByText('101 Main').or(details.getByText('Main Street')).first().waitFor();
  await look('leads-details');
  await page.keyboard.press('Escape');
  expect(await details.count()).toBe(0);
  expect(await page.evaluate(() => document.activeElement?.textContent)).toBe(name);

  await first.getByRole('button', { name: 'Audit' }).click();
  expect(await page.getByRole('region', { name: /^Details for/ }).count()).toBe(0);
  const score = first.getByRole('button', { name: /\/100/ });
  await score.waitFor({ timeout: 80_000 });
  await page.getByRole('region', { name: 'Audits' }).getByText(/Audit \d+\/100/).waitFor();
  await first.locator('.col-name button').click();
  await look('leads-audited');

  await page.getByLabel('Google profile audit score').selectOption('40');
  await page.getByText('No leads match these filters').or(page.getByRole('heading', { name: / of / })).first().waitFor();
  await page.getByRole('button', { name: /^Clear/ }).first().click();
  await page.getByLabel('Sort leads').selectOption('name');
  const names = await page.locator('.col-name button').allTextContents();
  expect(names).toEqual([...names].sort((x, y) => x.localeCompare(y)));
  expect(await button('Export CSV').isEnabled()).toBe(true);
}, 120_000);

it('audit report on screen and on paper', async () => {
  leadId = (await b.state()).results.find((l: any) => l.gbpAudit?.status === 'done').id;
  await open('settings/index.html');
  await page.getByLabel('Show on the audit page').check(); // waits for the plan to load
  await page.getByLabel('Agency name').fill('Acme Digital');
  await page.getByLabel('Contact email').fill('hello@acme.example');
  await button('Save settings').click();
  await page.getByText('Your settings are saved.').waitFor();

  await open(`audit/index.html?leadId=${encodeURIComponent(leadId)}`);
  await page.getByText('Acme Digital', { exact: true }).waitFor();
  await page.getByRole('heading', { name: 'No Website Found' }).waitFor();
  await page.getByRole('heading', { name: 'Contact details found' }).waitFor();
  await look('audit');
  await page.getByRole('button', { name: /^Export/ }).click();
  await page.getByRole('menuitem', { name: 'Download PDF' }).waitFor();
  await page.keyboard.press('Escape');

  await page.emulateMedia({ media: 'print' });
  expect(await page.locator('.rail').isVisible()).toBe(false);
  expect(await page.locator('.print-score').innerText()).toMatch(/\d+\/100/);
  expect(await page.getByRole('button').count()).toBe(0);
  await look('audit-print');
  await page.emulateMedia({ media: 'screen' });
}, 60_000);

it('dashboard, history and settings', async () => {
  await open('dashboard/index.html');
  await page.getByRole('heading', { name: 'Recent scans' }).waitFor();
  await page.getByText('Miami Plumbers').first().waitFor();
  await look('dashboard');
  await page.getByRole('link', { name: 'History' }).click();
  await page.getByRole('heading', { name: 'History', level: 1 }).waitFor();
  expect(await page.getByRole('link', { name: 'History' }).getAttribute('aria-current')).toBe('page');

  await page.getByText('Finished').first().waitFor();
  expect(await button('Open').count()).toBe(2);
  await look('history');
  await button('Local Scans').click();
  await page.getByText('Deep scan').waitFor();
  await look('history-local');
  await button('Audits').click();
  await page.getByText(/Audit \d+\/100/).waitFor();
  await look('history-audits');
  await button('Compare').click();
  await page.getByText('businesses appear in both scans').waitFor();
  await look('history-compare');
  await button('Lead scans').click();
  await button(/^Delete .*Roofers/i).click();
  await b.until(async () => (await button('Open').count()) === 1, 'scan to be deleted');

  await page.getByRole('link', { name: 'Settings' }).click();
  await page.getByText('Lifetime plan').waitFor();
  await look('settings');
  await button('Send feedback').click();
  await page.getByRole('dialog').getByText('Bug report').click();
  await look('feedback');
  await page.keyboard.press('Escape');
  await page.getByLabel('Yellow Pages').uncheck();
  await button('Save settings').click();
  await page.getByText('Your settings are saved.').waitFor();
  await page.reload();
  expect(await page.getByLabel('Agency name').inputValue()).toBe('Acme Digital');
  expect(await page.getByLabel('Yellow Pages').isChecked()).toBe(false);
}, 60_000);

it('every section of a Local Scan', async () => {
  await open('local-scan/index.html?view=history');
  await page.getByText('In both scans').waitFor();
  await look('local-scans');
  const deep = localScans.find((s) => s.mode === 'deep');
  await open(`local-scan/index.html?id=${deep.id}`);
  for (const section of ['Overview', 'Categories', 'Reviews', 'Location', 'Search 3-pack', 'Compare', 'Services', 'Hours', 'Attributes', 'Misc']) {
    await button(section).click();
    await page.getByRole('heading', { name: section, level: 2 }).waitFor();
      await look(`local-${section.toLowerCase().replace(/\W/g, '-')}`);
  }
  await open(`local-scan/index.html?id=${localScans.find((s) => s.mode === 'quick').id}`);
  await button('Services').click();
  await page.getByText('This section needs a Deep Scan').waitFor();
}, 90_000);

it('rank check by pin and by grid', async () => {
  const q = new URLSearchParams({ name: 'Miami Plumbing E4', address: '104 Main Street, Miami, Florida', lat: '25.70', lng: '-80.20', keyword: 'Plumbers in Miami, Florida' });
  await open(`rank-check/index.html?${q}`);
  await page.getByText('Where does it rank?').waitFor();
  await look('rank-empty');
  await page.locator('.leaflet-container').click({ position: { x: 300, y: 300 } });
  await page.getByText(/^Pin 1: #4/).waitFor({ timeout: 60_000 });
  await page.getByText('Who ranks at pin 1').waitFor();
  expect(await page.locator('.pin-detail .is-target').innerText()).toContain('Miami Plumbing E4');
  await button(/3×3 grid/).click();
  await page.getByText(/^Checking \d pins/).waitFor();
  await b.until(async () => (await page.getByText(/^Pin \d: #4/).count()) === 9, 'grid', 110_000);
  await look('rank-grid');
  await button('Remove pin 9').click();
  await page.getByText('8 pins').waitFor();
  await button('Clear all').click();
  await page.getByText('Where does it rank?').waitFor();
}, 200_000);

it('small window, purchase pages and empty pages', async () => {
  const deep = localScans.find((s) => s.mode === 'deep');
  for (const [name, path] of [
    ['leads', 'results/index.html'],
    ['audit', `audit/index.html?leadId=${encodeURIComponent(leadId)}`],
    ['dashboard', 'dashboard/index.html'],
    ['history', 'dashboard/index.html?tab=history'],
    ['settings', 'dashboard/index.html?tab=settings'],
    ['local-scan', `local-scan/index.html?id=${deep.id}`],
    ['rank', 'rank-check/index.html?name=Miami+Plumbing+E4&lat=25.7&lng=-80.2&keyword=Plumbers'],
  ]) {
    await open(path, 680, 800);
    await page.locator('h1').first().waitFor({ state: 'attached' });
    await look(`small-${name}`);
  }
  for (const [name, path] of [
    ['success', 'billing/success.html'],
    ['cancel', 'billing/cancel.html'],
    ['rank-none', 'rank-check/index.html'],
    ['audit-none', 'audit/index.html'],
    ['local-none', 'local-scan/index.html'],
  ]) {
    await open(path);
    await page.locator('h1').waitFor();
    await look(name);
  }
}, 90_000);

it('the free plan explains what is not saved', async () => {
  await b.stack.db.query("UPDATE profiles SET plan = 'free', email = NULL");
  await b.send({ type: 'AUTH_REFRESH_STATE' });
  for (const [name, path, text] of [
    ['free-leads', 'results/index.html', /not saved to history/],
    ['free-dashboard', 'dashboard/index.html', /not saved on the free plan/],
    ['free-history', 'dashboard/index.html?tab=history', /not saved on the free plan/],
    ['free-local', 'local-scan/index.html?view=history', /not saved on the free plan/],
    ['free-settings', 'dashboard/index.html?tab=settings', /only need a license key/],
  ] as const) {
    await open(path);
    if (name === 'free-leads') await page.locator('h1').waitFor();
    else await page.getByText(text).first().waitFor();
    await look(name);
  }
}, 60_000);
