import { spawn, type ChildProcess } from 'node:child_process';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ANON_KEY, signJwt, startStack } from '../backend/stack.mjs';

const site = path.resolve(__dirname, '../../website');
const { chromium } = createRequire(import.meta.url)('playwright');
let s: any;
let next: ChildProcess;
let base: string;
beforeAll(async () => {
  s = await startStack();
  const port = await new Promise<number>((resolve) => {
    const probe = createServer().listen(0, () => {
      const { port } = probe.address() as any;
      probe.close(() => resolve(port));
    });
  });
  base = `http://localhost:${port}`;
  next = spawn('node_modules/.bin/next', ['dev', '-p', String(port)], {
    cwd: site,
    detached: true,
    env: {
      ...process.env,
      NODE_ENV: 'development',
      NEXT_TELEMETRY_DISABLED: '1',
      NEXT_PUBLIC_SUPABASE_URL: s.url,
      NEXT_PUBLIC_SUPABASE_ANON_KEY: ANON_KEY,
      SUPABASE_SERVICE_ROLE_KEY: signJwt({ role: 'service_role' }),
      NO_PROXY: 'localhost,127.0.0.1',
      no_proxy: 'localhost,127.0.0.1',
    },
  });
  for (let i = 0; i < 200; i++) {
    if (await fetch(`${base}/robots.txt`).then(() => true, () => false)) return;
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('website did not start');
});
afterAll(async () => {
  if (next?.pid) process.kill(-next.pid, 'SIGKILL');
  await s?.stop();
});

const post = async (body: unknown) => {
  const res = await fetch(`${base}/api/contact`, { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body) });
  return { status: res.status, ...(await res.json()) };
};
const message = (over = {}) => ({ name: 'Ann', email: 'ann@example.test', message: 'Hello', ...over });
const rows = () => s.db.query('SELECT * FROM contact_submissions ORDER BY created_at');

describe('contact form', () => {
  it('saves a message', async () => {
    expect(await post(message({ email: 'Ann@Example.test' }))).toEqual({ status: 200, ok: true });
    expect(await rows()).toMatchObject([{ name: 'Ann', email: 'ann@example.test', phone: null }]);
  });
  it.each([
    ['broken JSON', '{', 400],
    ['null', 'null', 400],
    ['no name', message({ name: ' ' }), 400],
    ['bad email', message({ email: 'nope' }), 400],
    ['wrong types', message({ message: { a: 1 } }), 400],
    ['too large', message({ message: 'x'.repeat(30_000) }), 413],
  ])('rejects %s', async (_name, body, status) => {
    const res = await post(body);
    expect(res.status).toBe(status);
    expect(res.error).toBeTruthy();
    expect(await rows()).toHaveLength(1);
  });
  it('limits one sender without blocking others', async () => {
    const statuses = [];
    for (let i = 0; i < 6; i++) statuses.push((await post(message())).status);
    expect(statuses).toEqual([200, 200, 200, 200, 429, 429]);
    expect((await post(message({ email: 'bob@example.test' }))).status).toBe(200);
  });
});

describe('admin dashboard', () => {
  let browser: any;
  let admin: string;
  let customer: string;
  beforeAll(async () => {
    admin = await s.db.addUser({ email: 'owner@example.test', is_super_admin: true });
    customer = await s.db.addUser({ email: 'customer@example.test' });
    await s.db.query(`UPDATE auth.users SET encrypted_password = 'pw' WHERE id = ANY($1)`, [[admin, customer]]);
    await s.db.query(`DELETE FROM contact_submissions`);
    await s.db.query(`INSERT INTO contact_submissions (name, email, message, created_at)
      SELECT 'Sender ' || n, 's' || n || '@example.test', 'Message ' || n, now() - n * interval '1 minute' FROM generate_series(1, 30) n`);
    browser = await chromium.launch({ args: ['--no-proxy-server', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1'] });
  });
  afterAll(() => browser?.close());

  async function signIn(email = 'owner@example.test', hash = '', options = {}) {
    const page = await (await browser.newContext(options)).newPage();
    page.setDefaultTimeout(10_000);
    await page.goto(`${base}/admin${hash}`);
    await page.fill('input[type=email]', email);
    await page.fill('input[type=password]', 'pw');
    await page.keyboard.press('Enter');
    return page;
  }
  const one = async (sql: string, params: unknown[] = []) => (await s.db.query(sql, params))[0];

  it('shows the overview, and pages through the inbox', async () => {
    const page = await signIn();
    await page.getByRole('heading', { name: 'Needs you' }).waitFor();
    await page.getByRole('link', { name: /Inbox/ }).first().click();
    await page.getByText('Sender 1', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Next page' }).click();
    await page.getByText('Sender 30', { exact: true }).waitFor();
    expect(await page.getByText('Sender 1', { exact: true }).count()).toBe(0);
  });

  it('marks a message as done, and lowers the open count', async () => {
    const page = await signIn('owner@example.test', '#inbox');
    await page.getByLabel('30 open').first().waitFor();
    await page.getByText('Sender 3', { exact: true }).click();
    await page.getByRole('button', { name: 'Mark as done' }).click();
    await page.getByLabel('29 open').first().waitFor();
    expect((await one(`SELECT handled_at FROM contact_submissions WHERE name = 'Sender 3'`)).handled_at).toBeTruthy();
  });

  it('finds a user with the keyboard, suspends and restores them, and Back closes the panel', async () => {
    const page = await signIn();
    await page.getByRole('heading', { name: 'Needs you' }).waitFor();
    await page.keyboard.press('Control+k');
    await page.keyboard.type('customer@');
    await page.getByRole('option', { name: /customer@example.test/ }).waitFor();
    await page.keyboard.press('Enter');
    await page.getByRole('button', { name: 'Suspend', exact: true }).click();
    await page.getByLabel(/Reason/).fill('Spam');
    await page.getByRole('button', { name: 'Suspend account' }).click();
    await page.getByText(/Suspended .*: Spam/).waitFor();
    expect(await one(`SELECT account_status, suspended_reason FROM profiles WHERE id = $1`, [customer])).toEqual({ account_status: 'suspended', suspended_reason: 'Spam' });
    await page.getByRole('button', { name: 'Restore', exact: true }).click();
    await page.getByRole('button', { name: 'Restore account' }).click();
    await page.getByRole('button', { name: 'Suspend', exact: true }).waitFor();
    expect((await one(`SELECT account_status FROM profiles WHERE id = $1`, [customer])).account_status).toBe('active');
    expect(page.url()).toContain(customer);
    await page.goBack();
    await page.getByRole('dialog', { name: 'User details' }).waitFor({ state: 'detached' });
  });

  it('deletes a user only after the word is typed', async () => {
    const id = await s.db.addUser({ email: 'leaving@example.test' });
    const page = await signIn('owner@example.test', `#users?user=${id}`);
    await page.getByRole('button', { name: 'Delete forever' }).click();
    const dialog = page.getByRole('dialog', { name: /Delete this user/ });
    const button = dialog.getByRole('button', { name: 'Delete forever' });
    expect(await button.isDisabled()).toBe(true);
    await dialog.getByRole('textbox').fill('delete');
    await button.click();
    await page.getByRole('dialog', { name: 'User details' }).waitFor({ state: 'detached' });
    expect(await s.db.query(`SELECT 1 FROM auth.users WHERE id = $1`, [id])).toEqual([]);
  });

  it('changes a plan limit after showing the change', async () => {
    const { scans_per_month: old } = await one(`SELECT scans_per_month FROM plan_limits WHERE plan = 'free'`);
    const page = await signIn('owner@example.test', '#plans');
    await page.getByLabel('Lead scans').first().fill(String(old + 5));
    await page.getByRole('button', { name: 'Save' }).click();
    await page.getByRole('dialog').getByRole('button').last().click();
    await page.getByRole('dialog').waitFor({ state: 'detached' });
    expect((await one(`SELECT scans_per_month FROM plan_limits WHERE plan = 'free'`)).scans_per_month).toBe(old + 5);
    await s.db.query(`UPDATE plan_limits SET scans_per_month = $1 WHERE plan = 'free'`, [old]);
  });

  it('turns away an account that is not an admin', async () => {
    const page = await signIn('customer@example.test');
    await page.getByRole('heading', { name: 'No access' }).waitFor();
    await page.getByRole('button', { name: 'Use another account' }).click();
    await page.locator('input[type=password]').waitFor();
  });

  it('the link from a password email asks for a new password', async () => {
    const page = await (await browser.newContext()).newPage();
    page.setDefaultTimeout(10_000);
    await page.goto(`${base}/admin#access_token=${s.tokenFor(admin)}&refresh_token=r&expires_in=3600&token_type=bearer&type=recovery`);
    const dialog = page.getByRole('dialog', { name: 'Change password' });
    const sent = page.waitForRequest((r: any) => r.method() === 'PUT' && r.url().includes('/auth/v1/user'));
    await dialog.getByLabel(/New password/).fill('a much longer one');
    await dialog.getByRole('button', { name: 'Change password' }).click();
    expect((await sent).postDataJSON()).toMatchObject({ password: 'a much longer one' });
  });

  it('opens every page on a phone without scrolling sideways', async () => {
    const page = await signIn('owner@example.test', '', { viewport: { width: 360, height: 740 } });
    for (const name of ['Overview', 'Users', 'Inbox', 'Licenses', 'Activity', 'Plans', 'Admin log']) {
      await page.getByRole('button', { name: 'More' }).click();
      await page.getByRole('option', { name, exact: true }).click();
      await page.getByRole('heading', { level: 1, name }).waitFor();
      await page.locator('[aria-busy=true]').waitFor({ state: 'detached' });
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), name).toBeLessThanOrEqual(0);
    }
  });
});
