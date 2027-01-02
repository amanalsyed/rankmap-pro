import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { startStack } from './stack.mjs';

let s: any;
beforeAll(async () => {
  s = await startStack();
}, 120_000);
afterAll(() => s?.stop());
beforeEach(() => {
  s.creem.calls.length = 0;
  s.creem.respond = null;
});

let n = 0;
/** A purchase: unique dashed key, order and email. */
function purchase(overrides: Record<string, unknown> = {}) {
  n += 1;
  const key = `ABC${n}-DEF${n}-GHI${n}`;
  const email = `buyer${n}@example.test`;
  const orderId = `ord_${n}`;
  const payload = {
    id: `evt_${n}`,
    eventType: 'checkout.completed',
    object: {
      id: `ch_${n}`,
      order: { id: orderId, customer: `cust_${n}`, product: 'prod', amount: 4900, currency: 'USD' },
      customer: { id: `cust_${n}`, email },
      license_keys: [{ id: `lic_${n}`, key, activation_limit: 1 }],
      ...overrides,
    },
  };
  return { key, stored: key.replace(/-/g, ''), email, orderId, payload };
}
const refund = (orderId: string) => ({ id: 'evt_r', eventType: 'refund.created', object: { id: 're_1', order: { id: orderId } } });
const license = async (key: string) => (await s.db.query('SELECT * FROM licenses WHERE license_key = $1', [key]))[0];
const profile = async (id: string) => (await s.db.query('SELECT * FROM profiles WHERE id = $1', [id]))[0];
const authUser = async (id: string) => (await s.db.query('SELECT * FROM auth.users WHERE id = $1', [id]))[0];
const activate = (userId: string, key: string) => s.call('creem-activate-license', { license_key: key }, { token: s.tokenFor(userId) });

/** Make one table's writes fail, as an outage would, while `fn` runs. */
async function withBrokenTable(table: string, fn: () => Promise<void>) {
  await s.db.query(`CREATE OR REPLACE FUNCTION pg_temp_fail() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'simulated outage'; END $$`);
  await s.db.query(`CREATE TRIGGER broken BEFORE INSERT OR UPDATE ON ${table} FOR EACH ROW EXECUTE FUNCTION pg_temp_fail()`);
  try {
    await fn();
  } finally {
    await s.db.query(`DROP TRIGGER broken ON ${table}`);
  }
}

describe('creem-webhook', () => {
  it('rejects missing, malformed and wrong signatures without writing anything', async () => {
    const p = purchase();
    expect((await s.call('creem-webhook', p.payload)).status).toBe(401);
    expect((await s.webhook(p.payload, { signature: 'nonsense' })).status).toBe(401);
    expect((await s.webhook(p.payload, { secret: 'wrong' })).status).toBe(401);
    expect(await license(p.stored)).toBeUndefined();
  });

  it('saves the license from a signed checkout', async () => {
    const p = purchase();
    expect((await s.webhook(p.payload)).status).toBe(200);
    expect(await license(p.stored)).toMatchObject({ email: p.email, status: 'active', user_id: null, metadata: { original_key: p.key } });
  });

  it('answers 5xx when the license cannot be saved, so Creem retries', async () => {
    const p = purchase();
    await withBrokenTable('licenses', async () => {
      expect((await s.webhook(p.payload)).status).toBe(500);
    });
    expect((await s.webhook(p.payload)).status).toBe(200);
    expect(await license(p.stored)).toBeDefined();
  });

  it('refuses to invent a customer email', async () => {
    const p = purchase({ customer: undefined });
    expect((await s.webhook(p.payload)).status).toBe(500);
  });

  it('a refund revokes the license and downgrades the user; a replayed checkout does not undo it', async () => {
    const p = purchase();
    const id = await s.db.addUser({ anonymous: true });
    await s.webhook(p.payload);
    expect((await activate(id, p.key)).status).toBe(200);
    expect((await profile(id)).plan).toBe('lifetime');

    expect((await s.webhook(refund(p.orderId))).status).toBe(200);
    expect(await profile(id)).toMatchObject({ plan: 'free', license_key: null });
    expect((await license(p.stored)).status).toBe('refunded');

    expect((await s.webhook(p.payload)).status).toBe(200);
    expect((await license(p.stored)).status).toBe('refunded');
    expect((await activate(id, p.key)).status).toBe(400);
  });

  it('acknowledges other events and never logs emails or full keys', async () => {
    expect((await s.webhook({ id: 'evt_x', eventType: 'subscription.canceled' })).status).toBe(200);
    const logs = s.logs.join('');
    expect(logs).not.toContain('@example.test');
    expect(logs).not.toMatch(/ABC\d+-?DEF/);
  });
});

describe('creem-validate-license', () => {
  it('accepts the key with or without dashes, spaces and capitals', async () => {
    const p = purchase();
    await s.webhook(p.payload);
    for (const key of [p.key, p.stored, ` ${p.key.toLowerCase()} `]) {
      const { status, data } = await s.call('creem-validate-license', { license_key: key });
      expect(status).toBe(200);
      expect(data.license).toMatchObject({ key: p.stored, email: p.email });
    }
  });

  it('gives clear errors for unknown, empty and malformed input', async () => {
    expect((await s.call('creem-validate-license', { license_key: 'NOPE' })).status).toBe(404);
    expect((await s.call('creem-validate-license', { license_key: 42 })).status).toBe(400);
    expect((await s.call('creem-validate-license', null, { raw: '{bad' })).status).toBe(400);
  });
});

describe('creem-activate-license', () => {
  it('needs a valid session', async () => {
    expect((await s.call('creem-activate-license', { license_key: 'X' })).status).toBe(401);
    expect((await s.call('creem-activate-license', { license_key: 'X' }, { token: 'forged' })).status).toBe(401);
  });

  it('upgrades an anonymous user, who can then sign in with email + key', async () => {
    const p = purchase();
    await s.webhook(p.payload);
    const id = await s.db.addUser({ anonymous: true });
    const { status, data } = await activate(id, p.key);
    expect(status).toBe(200);
    expect(data).toMatchObject({ success: true, plan: 'lifetime', email: p.email });
    expect(await profile(id)).toMatchObject({ plan: 'lifetime', email: p.email, license_key: p.stored });
    // The extension strips dashes before signing in, whatever the user typed.
    expect(await authUser(id)).toMatchObject({ email: p.email, encrypted_password: p.stored, is_anonymous: false });
    expect(s.creem.calls).toEqual([{ key: p.key, instance_name: id }]);
  });

  it('lets exactly one of several users racing for a key win', async () => {
    const p = purchase();
    await s.webhook(p.payload);
    const ids = await Promise.all(Array.from({ length: 6 }, () => s.db.addUser({ anonymous: true })));
    const results = await Promise.all(ids.map((id) => activate(id, p.key)));
    expect(results.filter((r) => r.status === 200)).toHaveLength(1);
    expect(s.creem.calls).toHaveLength(1);
    const rows = await s.db.query(`SELECT id FROM profiles WHERE license_key = $1`, [p.stored]);
    expect(rows).toHaveLength(1);
  });

  it('can be retried after a failure without using a second Creem activation', async () => {
    const p = purchase();
    await s.webhook(p.payload);
    const id = await s.db.addUser({ anonymous: true });
    s.creem.respond = () => (s.creem.calls.length > 1 ? [400, { message: 'activation limit reached' }] : undefined);
    await withBrokenTable('profiles', async () => {
      const { status, data } = await activate(id, p.key);
      expect(status).toBe(500);
      expect(data.error).not.toContain('simulated outage');
    });
    expect((await activate(id, p.key)).status).toBe(200);
    expect(s.creem.calls).toHaveLength(1);
    expect((await profile(id)).plan).toBe('lifetime');
  });

  it('releases the key when Creem rejects it', async () => {
    const p = purchase();
    await s.webhook(p.payload);
    const id = await s.db.addUser({ anonymous: true });
    s.creem.respond = () => [403 + 1, { message: 'License not found' }];
    const { status, data } = await activate(id, p.key);
    expect(status).toBe(400);
    expect(data.error).toMatch(/not found/i);
    expect(await license(p.stored)).toMatchObject({ user_id: null, activated_at: null });
    expect((await profile(id)).plan).toBe('free');
  });

  it('still activates when Creem is down, and flags it for follow-up', async () => {
    const p = purchase();
    await s.webhook(p.payload);
    const id = await s.db.addUser({ anonymous: true });
    s.creem.respond = () => [503, {}];
    expect((await activate(id, p.key)).status).toBe(200);
    expect((await license(p.stored)).metadata).toMatchObject({ creem_activation_pending: true, original_key: p.key });
  });

  it('unlocks the plan even if the purchase email already has an account', async () => {
    const p = purchase();
    await s.webhook(p.payload);
    await s.db.addUser({ email: p.email });
    const id = await s.db.addUser({ anonymous: true });
    const { status, data } = await activate(id, p.key);
    expect(status).toBe(200);
    expect(data.warning).toMatch(/already has an account/);
    expect(await profile(id)).toMatchObject({ plan: 'lifetime', email: null });
  });

  it('refuses a second license, and suspended accounts', async () => {
    const [a, b] = [purchase(), purchase()];
    await s.webhook(a.payload);
    await s.webhook(b.payload);
    const id = await s.db.addUser({ anonymous: true });
    await activate(id, a.key);
    expect((await activate(id, b.key)).data.error).toMatch(/different license/);
    const suspended = await s.db.addUser({ email: 'sus@example.test', account_status: 'suspended' });
    expect((await activate(suspended, b.key)).status).toBe(403);
    expect((await license(b.stored)).user_id).toBeNull();
  });
});

describe('admin-api', () => {
  let admin: string;
  const api = (action: string, payload = {}, userId = admin) =>
    s.call('admin-api', { action, ...payload }, { token: s.tokenFor(userId) });
  beforeAll(async () => {
    admin = await s.db.addUser({ email: 'owner@example.test', is_super_admin: true });
  });

  it('refuses everyone but active super admins, with CORS headers so the browser can show why', async () => {
    const user = await s.db.addUser({ email: 'normal@example.test' });
    const suspended = await s.db.addUser({ email: 'ex-admin@example.test', is_super_admin: true, account_status: 'suspended' });
    for (const res of [await api('stats', {}, user), await api('stats', {}, suspended), await s.call('admin-api', { action: 'stats' })]) {
      expect([401, 403]).toContain(res.status);
      expect(res.headers.get('access-control-allow-origin')).toBe('*');
    }
  });

  it('search text cannot add filter conditions', async () => {
    await s.db.addUser({ email: 'find_me@example.test' });
    await s.db.addUser({ email: 'findXme@example.test' });
    for (const search of ['zzz%,plan.eq.free', 'zzz),or(plan.eq.free', 'zzz","x']) {
      const users = await api('list_users', { search });
      expect(users.status).toBe(200);
      expect(users.data.users).toEqual([]);
      const licenses = await api('list_licenses', { search });
      expect(licenses.status).toBe(200);
      expect(licenses.data.licenses).toEqual([]);
    }
    const { data } = await api('list_users', { search: 'find_me' });
    expect(data.users.map((u: any) => u.email)).toEqual(['find_me@example.test']);
  });

  it('finds users and licenses by a pasted key with dashes', async () => {
    const p = purchase();
    await s.webhook(p.payload);
    const id = await s.db.addUser({ anonymous: true });
    await activate(id, p.key);
    expect((await api('list_users', { search: p.key })).data.users.map((u: any) => u.id)).toEqual([id]);
    expect((await api('list_licenses', { search: p.key })).data.licenses).toHaveLength(1);
  });

  it('suspend, restore, soft delete and hard delete work and are audited', async () => {
    const id = await s.db.addUser({ email: 'target@example.test' });
    expect((await api('suspend_user', { user_id: id, reason: 'test' })).status).toBe(200);
    expect((await profile(id)).account_status).toBe('suspended');
    await api('restore_user', { user_id: id });
    expect((await profile(id)).account_status).toBe('active');
    await api('delete_user', { user_id: id });
    expect((await authUser(id)).banned_until).not.toBeNull();
    expect((await api('hard_delete_user', { user_id: id })).status).toBe(200);
    expect(await profile(id)).toBeUndefined();
    const log = await s.db.query(`SELECT action, details FROM admin_audit_log ORDER BY created_at`);
    expect(log.map((l: any) => l.action)).toEqual(['suspend_user', 'restore_user', 'delete_user', 'hard_delete_user']);
    expect(log[3].details).toEqual({ deleted_user_id: id });
    expect((await api('suspend_user', { user_id: admin })).status).toBe(400);
  });

  it('reassigns and revokes licenses', async () => {
    const p = purchase();
    await s.webhook(p.payload);
    const from = await s.db.addUser({ anonymous: true });
    const to = await s.db.addUser({ email: 'to@example.test' });
    await activate(from, p.key);
    const { id } = await license(p.stored);

    expect((await api('reassign_license', { license_id: id, user_id: '00000000-0000-0000-0000-000000000000' })).status).toBe(404);
    expect((await profile(from)).plan).toBe('lifetime');

    expect((await api('reassign_license', { license_id: id, user_id: to })).status).toBe(200);
    expect(await profile(from)).toMatchObject({ plan: 'free', license_key: null });
    expect(await profile(to)).toMatchObject({ plan: 'lifetime', license_key: p.stored, email: 'to@example.test' });

    expect((await api('revoke_license', { license_id: id })).status).toBe(200);
    expect(await profile(to)).toMatchObject({ plan: 'free', license_key: null });
  });

  it('impersonation uses the sign-in email', async () => {
    const id = await s.db.addUser({ email: 'real@example.test' });
    await s.db.query(`UPDATE profiles SET email = 'stale@example.test' WHERE id = $1`, [id]);
    expect((await api('generate_impersonation_link', { user_id: id })).data.link).toContain('real@example.test');
  });

  it('a date filter includes the whole end day', async () => {
    const id = await s.db.addUser({ email: 'dates@example.test' });
    await s.db.query(`INSERT INTO activity_events (user_id, event_type, created_at) VALUES ($1,'scan_started','2026-05-10T18:00:00Z')`, [id]);
    const { data } = await api('list_activity', { user_id: id, date_from: '2026-05-10', date_to: '2026-05-10' });
    expect(data.total).toBe(1);
  });

  it('totals and exports cover more than 1000 rows, and exports defuse formulas', async () => {
    await s.db.query(`INSERT INTO auth.users (email) SELECT 'bulk' || g || '@example.test' FROM generate_series(1, 2300) g`);
    await s.db.query(`INSERT INTO usage_counters (user_id, scans_used) SELECT id, 2 FROM profiles WHERE email LIKE 'bulk%'`);
    await s.db.addUser({ email: `=HYPERLINK("http://evil.test")@example.test` });
    const stats = await api('stats');
    expect(stats.status).toBe(200);
    expect(stats.data.usageThisMonth.scans).toBeGreaterThanOrEqual(4600);
    expect(stats.data.signupsByDay).toHaveLength(30);
    expect(stats.data.signupsByDay[29].count).toBeGreaterThan(2300);

    const { data } = await api('export_users_csv');
    const [{ count }] = await s.db.query('SELECT COUNT(*)::int AS count FROM profiles');
    expect(data.csv.split('\n')).toHaveLength(count + 1);
    expect(data.csv).toContain(`"'=HYPERLINK(""http`);
    const usage = await api('export_usage_csv');
    expect(usage.data.csv.split('\n').filter((l: string) => l.includes('bulk'))).toHaveLength(2300);
  }, 60_000);

  it('rejects malformed requests', async () => {
    expect((await s.call('admin-api', null, { raw: '[', token: s.tokenFor(admin) })).status).toBe(400);
    expect((await api('nope')).status).toBe(400);
    expect((await api('change_plan', { user_id: admin, plan: 'enterprise' })).status).toBe(400);
  });
});

describe('submit-feedback and log-activity', () => {
  const message = 'A long enough message';
  it('stores feedback, then limits each sender', async () => {
    const send = () => s.call('submit-feedback', { category: 'bug', message, email: 'fan@example.test' });
    for (let i = 0; i < 5; i += 1) expect((await send()).status).toBe(200);
    expect((await send()).status).toBe(429);
    expect((await s.call('submit-feedback', { category: 'bug', message, email: 'another@example.test' })).status).toBe(200);
  });

  it('validates feedback', async () => {
    for (const body of [{ category: 'x', message }, { category: 'bug', message: 'short' }, { category: 'bug', message, email: 'bad' }]) {
      expect((await s.call('submit-feedback', body)).status).toBe(400);
    }
  });

  it('logs allowed events for signed-in users only, with a size and rate limit', async () => {
    const id = await s.db.addUser({ anonymous: true });
    const token = s.tokenFor(id);
    const log = (body: object, opts = {}) => s.call('log-activity', body, { token, ...opts });
    expect((await log({ event_type: 'scan_started', metadata: { niche: 'x' } })).status).toBe(200);
    expect((await log({ event_type: 'hack' })).status).toBe(400);
    expect((await log({ event_type: 'scan_started', metadata: { x: 'y'.repeat(5000) } })).status).toBe(400);
    expect((await log({ event_type: 'scan_started' }, { token: undefined })).status).toBe(401);
    await s.db.query(`INSERT INTO activity_events (user_id, event_type) SELECT $1, 'scan_started' FROM generate_series(1, 60)`, [id]);
    expect((await log({ event_type: 'scan_started' })).status).toBe(429);
  });
});
