import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startDatabase } from './stack.mjs';

const HARDENING = '20270101000000_security_hardening.sql';
let db: any;
beforeAll(async () => {
  db = await startDatabase();
});
afterAll(() => db?.stop());

const counter = async (id: string) =>
  (await db.query('SELECT * FROM public.usage_counters WHERE user_id = $1', [id]))[0];
const parallel = (n: number, fn: () => Promise<any>) => Promise.all(Array.from({ length: n }, fn));

describe('before the hardening migration (documents the bugs it fixes)', () => {
  let old: any;
  beforeAll(async () => {
    old = await startDatabase({ upTo: HARDENING });
  });
  afterAll(() => old?.stop());

  it('a free user could make themselves a lifetime super admin', async () => {
    const id = await old.addUser({ email: 'a@example.test' });
    const rows = await old.as(
      id,
      `UPDATE profiles SET plan = 'lifetime', is_super_admin = true WHERE id = auth.uid() RETURNING plan, is_super_admin`
    );
    expect(rows).toEqual([{ plan: 'lifetime', is_super_admin: true }]);
  });

  it('anyone could rewrite plan limits without signing in', async () => {
    const rows = await old.as(null, `UPDATE plan_limits SET scans_per_month = 999 WHERE plan = 'free' RETURNING plan`);
    expect(rows).toHaveLength(1);
  });

  it('parallel requests could exceed the quota or crash', async () => {
    const id = await old.addUser({ email: 'b@example.test' });
    const results = await Promise.allSettled(
      Array.from({ length: 20 }, () => old.as(id, 'SELECT consume_quick_scan_quota() AS r'))
    );
    const allowed = results.filter((r) => r.status === 'fulfilled' && r.value[0].r.allowed).length;
    const crashed = results.filter((r) => r.status === 'rejected').length;
    expect(allowed > 3 || crashed > 0).toBe(true);
  });
});

describe('access control', () => {
  it.each([
    `UPDATE profiles SET plan = 'lifetime'`,
    `UPDATE profiles SET is_super_admin = true`,
    `DELETE FROM profiles`,
    `UPDATE plan_limits SET scans_per_month = -1`,
    `DELETE FROM plan_capabilities`,
    `UPDATE usage_counters SET scans_used = 0`,
    `INSERT INTO licenses (license_key, email) VALUES ('FAKE', 'x@example.test')`,
    `SELECT * FROM activity_events`,
    `SELECT * FROM admin_audit_log`,
    `SELECT * FROM contact_submissions`,
    `SELECT * FROM feedback`,
    `SELECT admin_dashboard_aggregates()`,
    `SELECT admin_insights(7)`,
    `SELECT * FROM admin_users`,
    `SELECT * FROM admin_inbox`,
  ])('signed-in and anonymous callers cannot run: %s', async (sql) => {
    const id = await db.addUser({ email: `${Math.random()}@example.test` });
    await expect(db.as(id, sql)).rejects.toThrow(/permission denied/);
    await expect(db.as(null, sql)).rejects.toThrow(/permission denied/);
  });

  it('users read only their own profile, usage and licenses', async () => {
    const [mine, other] = [await db.addUser({ email: 'mine@example.test' }), await db.addUser({ email: 'other@example.test' })];
    await db.query(`INSERT INTO licenses (license_key, email, user_id) VALUES ('K1','m',$1),('K2','o',$2)`, [mine, other]);
    await db.as(other, 'SELECT consume_scan_quota()');
    expect(await db.as(mine, 'SELECT id FROM profiles')).toEqual([{ id: mine }]);
    expect(await db.as(mine, 'SELECT license_key FROM licenses')).toEqual([{ license_key: 'K1' }]);
    expect(await db.as(mine, 'SELECT * FROM usage_counters')).toEqual([]);
    expect(await db.as(null, 'SELECT * FROM profiles')).toEqual([]);
  });

  it('plan tables stay readable and keep the expected free limits', async () => {
    const [limits] = await db.as(null, `SELECT * FROM plan_limits WHERE plan = 'free'`);
    expect(limits).toMatchObject({
      scans_per_month: 2, quick_scans_per_month: 3, deep_scans_per_month: 3,
      audits_per_month: 3, enrichment_scans_per_month: 1, csv_exports_per_month: 1,
    });
  });

  it('pins search_path on every SECURITY DEFINER function', async () => {
    const rows = await db.query(
      `SELECT proname FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND prosecdef
       AND NOT COALESCE(array_to_string(proconfig, ','), '') LIKE '%search_path=%'`
    );
    expect(rows).toEqual([]);
  });
});

describe('sign-up', () => {
  it('creates a free profile for anonymous and email users', async () => {
    await db.addUser({ anonymous: true });
    await db.addUser({ anonymous: true });
    const id = await db.addUser({ email: 'new@example.test' });
    expect(await db.query('SELECT email, plan, is_super_admin FROM profiles WHERE id = $1', [id])).toEqual([
      { email: 'new@example.test', plan: 'free', is_super_admin: false },
    ]);
  });
});

describe('quotas', () => {
  it.each([
    ['consume_scan_quota()', 'scans_used', 2],
    ['consume_quick_scan_quota()', 'quick_scans_used', 3],
    ['consume_audit_quota()', 'audits_used', 3],
    ['consume_enrichment_scan_quota()', 'enrichment_scans_used', 1],
    ['consume_csv_export_quota()', 'csv_exports_used', 1],
    ['consume_deep_scan_quota(1)', 'businesses_deep_scanned', 3],
  ])('%s allows exactly the free limit under 25 parallel calls', async (fn, column, limit) => {
    const id = await db.addUser({ anonymous: true });
    const results = await parallel(25, () => db.as(id, `SELECT ${fn} AS r`));
    expect(results.filter((r) => r[0].r.allowed)).toHaveLength(limit);
    expect((await counter(id))[column]).toBe(limit);
  });

  it('is unlimited for lifetime', async () => {
    const id = await db.addUser({ email: 'life@example.test', plan: 'lifetime' });
    const results = await parallel(10, () => db.as(id, 'SELECT consume_scan_quota() AS r'));
    expect(results.every((r) => r[0].r.allowed)).toBe(true);
  });

  it('refuses expired, suspended and signed-out callers', async () => {
    const expired = await db.addUser({ email: 'exp@example.test', plan: 'pro', plan_expires_at: new Date(Date.now() - 1000) });
    const suspended = await db.addUser({ email: 'sus@example.test', account_status: 'suspended' });
    for (const id of [expired, suspended, null]) {
      const [{ r }] = await db.as(id, 'SELECT consume_scan_quota() AS r');
      expect(r.allowed).toBe(false);
    }
  });

  it('deep scans are all-or-nothing and ignore zero or negative counts', async () => {
    const id = await db.addUser({ anonymous: true });
    const consume = async (n: number) => (await db.as(id, 'SELECT consume_deep_scan_quota($1) AS r', [n]))[0].r.allowed;
    expect(await consume(4)).toBe(false);
    expect(await consume(-5)).toBe(true);
    expect(await consume(3)).toBe(true);
    expect(await consume(1)).toBe(false);
    expect((await counter(id)).businesses_deep_scanned).toBe(3);
  });

  it('get_current_usage reports the plan and limits', async () => {
    const id = await db.addUser({ anonymous: true });
    await db.as(id, 'SELECT consume_scan_quota()');
    const [{ u }] = await db.as(id, 'SELECT get_current_usage() AS u');
    expect(u).toMatchObject({ plan: 'free', scans_used: 1, scans_limit: 2 });
  });
});

describe('migration', () => {
  it('can be run again safely', async () => {
    const { readFileSync } = await import('node:fs');
    await db.query(readFileSync(`supabase/migrations/${HARDENING}`, 'utf8'));
  });
});

it('the security migration can be rolled back and applied again', async () => {
  const { readFileSync } = await import('node:fs');
  const sql = (file: string) => readFileSync(new URL(`../../supabase/${file}`, import.meta.url), 'utf8');
  const fresh = await startDatabase();
  try {
    const id = await fresh.addUser({ email: 'kept@example.test', plan: 'lifetime' });
    await fresh.query(sql('rollback/20270101000000_security_hardening.down.sql'));
    await fresh.query(sql('migrations/20270101000000_security_hardening.sql'));
    expect(await fresh.query('SELECT email, plan FROM profiles WHERE id = $1', [id])).toEqual([{ email: 'kept@example.test', plan: 'lifetime' }]);
    await expect(fresh.as(id, `UPDATE profiles SET is_super_admin = true WHERE id = $1`, [id])).rejects.toThrow(/permission denied/);
  } finally {
    await fresh.stop();
  }
});
