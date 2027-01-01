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
  afterAll(() => browser?.close());
  it('signs in, and paging through contact messages shows each page', async () => {
    const id = await s.db.addUser({ email: 'owner@example.test', is_super_admin: true });
    await s.db.query(`UPDATE auth.users SET encrypted_password = 'pw' WHERE id = $1`, [id]);
    await s.db.query(`DELETE FROM contact_submissions`);
    await s.db.query(`INSERT INTO contact_submissions (name, email, message, created_at)
      SELECT 'Sender ' || n, 's' || n || '@example.test', 'm', now() - n * interval '1 minute' FROM generate_series(1, 30) n`);
    browser = await chromium.launch({ args: ['--no-proxy-server', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1'] });
    const page = await browser.newPage();
    await page.goto(`${base}/admin`);
    await page.fill('input[type=email]', 'owner@example.test');
    await page.fill('input[type=password]', 'pw');
    await page.keyboard.press('Enter');
    await page.getByRole('button', { name: /contact/i }).first().click();
    await page.getByText('Sender 1', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await page.getByText('Sender 30', { exact: true }).waitFor();
    expect(await page.getByText('Sender 1', { exact: true }).count()).toBe(0);
  });
});
