import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { launch } from './browser.mjs';

let b: any;
let ui: any;
beforeAll(async () => {
  b = await launch({ extensionDir: inject('extensionDir'), listings: 3 });
  await b.signIn();
  await b.send({ type: 'SET_ENRICHMENT_SETTINGS', settings: { enrichDuringScan: false } });
});
afterAll(() => b?.close());

const open = async (path: string) => {
  await ui?.close();
  ui = await b.context.newPage();
  await ui.goto(`chrome-extension://${b.extensionId}/src/${path}/index.html`);
};
async function buy(key: string, email: string) {
  const res = await b.stack.webhook({
    id: `evt_${key}`,
    eventType: 'checkout.completed',
    object: { id: `ch_${key}`, order: { id: `ord_${key}`, customer: 'c', product: 'p', amount: 4900, currency: 'USD' }, customer: { id: 'c', email }, license_keys: [{ id: `lic_${key}`, key, activation_limit: 1 }] },
  });
  expect(res.status).toBe(200);
}
async function activate(key: string) {
  await open('settings');
  await ui.fill('#license-key', key);
  await ui.click('form button[type=submit]');
}
const me = async () => (await b.send({ type: 'AUTH_REFRESH_STATE' })).state;

describe('popup', () => {
  it('keeps what the user is typing while updates arrive', async () => {
    await b.send({ type: 'START_SCAN', params: { niche: 'Roofers', location: 'Miami, Florida', count: 3 } });
    await b.until(async () => (await b.state()).progress.status === 'complete', 'scan');
    await open('popup');
    await ui.getByRole('button', { name: 'New scan' }).click();
    const niche = ui.getByLabel('Business type');
    await b.until(async () => (await niche.inputValue()) === 'Roofers', 'last search');
    await niche.fill('Dentists');
    await new Promise((r) => setTimeout(r, 6000)); // longer than one refresh
    expect(await niche.inputValue()).toBe('Dentists');
  });
});

describe('CSV export', () => {
  it('a cancelled Save dialog saves nothing and does not use up the monthly export', async () => {
    await open('popup');
    await ui.evaluate(() => {
      const w = window as any;
      w.saved = [];
      w.reply = () => Promise.reject(new Error('Download canceled by the user'));
      chrome.downloads.download = ((o: any) => { w.saved.push(o.filename); return w.reply(); }) as any;
      HTMLAnchorElement.prototype.click = function () { w.saved.push('anchor'); };
      window.alert = (m) => { w.alerted = m; };
    });
    const csv = ui.getByRole('button', { name: /csv/i }).first();
    await csv.click();
    await b.until(() => ui.evaluate(() => (window as any).saved.length), 'save dialog');
    await new Promise((r) => setTimeout(r, 1000));
    expect(await ui.evaluate(() => (window as any).saved)).toHaveLength(1);
    await ui.evaluate(() => { (window as any).reply = () => Promise.resolve(1); });
    await csv.click();
    await b.until(() => ui.evaluate(() => (window as any).saved.length === 2), 'second try');
    expect(await ui.evaluate(() => (window as any).alerted)).toBeUndefined();
    await csv.click(); // the free plan has one export a month
    await b.until(() => ui.evaluate(() => (window as any).alerted), 'limit message');
  });
});

describe('license', () => {
  it('shows an error for a wrong key and stays on the free plan', async () => {
    await activate('WRONG-KEY');
    await ui.getByText(/invalid|not found/i).first().waitFor();
    expect((await me()).profile.plan).toBe('free');
  });

  it('shows a connection error when offline, without losing the account', async () => {
    const before = (await me()).profile.id;
    b.stack.offline = true;
    await activate('ABC-DEF-1');
    await ui.getByText(/could not reach the server/i).waitFor();
    b.stack.offline = false;
    expect((await me()).profile.id).toBe(before);
  });

  it('a new customer upgrades their account and keeps it', async () => {
    const before = (await me()).profile.id;
    await buy('NEW-CUST-01', 'new@example.test');
    await activate('new-cust-01');
    await ui.getByText('License Key: NEWCUST01').waitFor({ timeout: 8000 });
    expect((await me()).profile).toMatchObject({ id: before, plan: 'lifetime', email: 'new@example.test' });
  });

  it('the same key signs the customer in on another device', async () => {
    const owner = (await me()).profile.id;
    await ui.close();
    await b.page.evaluate(() => chrome.storage.local.clear()); // as on a fresh install
    await b.stopWorker();
    await b.signIn(); // which starts with an anonymous account
    expect((await me()).profile.id).not.toBe(owner);
    await activate('NEW-CUST-01');
    await ui.getByText('License Key: NEWCUST01').waitFor({ timeout: 8000 });
    expect((await me()).profile).toMatchObject({ id: owner, plan: 'lifetime' });
    expect(b.stack.creem.calls).toHaveLength(1);
  });

  it('signing out does not hand out a fresh free allowance', async () => {
    await b.send({ type: 'AUTH_SIGN_OUT' });
    await b.stopWorker();
    await new Promise((r) => setTimeout(r, 1500));
    expect((await me()).profile).toBeNull();
  });

  it('warns when the purchase email already has an account', async () => {
    await b.page.evaluate(() => chrome.storage.local.clear());
    await b.stopWorker();
    await b.signIn();
    await b.stack.db.addUser({ email: 'taken@example.test' });
    await buy('TAKEN-01', 'taken@example.test');
    await activate('TAKEN-01');
    await ui.getByRole('alert').waitFor({ timeout: 8000 });
    expect((await me()).profile.plan).toBe('lifetime');
  });
});
