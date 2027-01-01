// Starts a throwaway local copy of the backend: real Postgres with our real migrations, real
// PostgREST, and our real edge functions in Deno. Auth (GoTrue) and Creem are small fakes, as
// neither can run here. Nothing in this file can reach the hosted Supabase project.
import { spawn, execFileSync } from 'node:child_process';
import { createHmac, randomUUID } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '../..');
const JWT_SECRET = 'local-test-secret-that-is-at-least-32-characters';
export const WEBHOOK_SECRET = 'local-webhook-secret';
const POSTGREST_VERSION = 'v12.2.3';

const b64 = (v) => Buffer.from(typeof v === 'string' ? v : JSON.stringify(v)).toString('base64url');
const hmac = (data) => createHmac('sha256', JWT_SECRET).update(data).digest('base64url');
export function signJwt(claims) {
  const head = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ exp: Math.floor(Date.now() / 1000) + 3600, ...claims })}`;
  return `${head}.${hmac(head)}`;
}
function verifyJwt(token) {
  const [h, p, s] = String(token).split('.');
  if (!p || hmac(`${h}.${p}`) !== s) return null;
  return JSON.parse(Buffer.from(p, 'base64url').toString());
}
/** Fixed, so the extension under test can be built with it before the stack is up. */
export const ANON_KEY = signJwt({ role: 'anon', exp: 4102444800 });
const freePort = () =>
  new Promise((resolve) => {
    const s = net.createServer().listen(0, '127.0.0.1', () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
  });
const readBody = async (req) => {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  return Buffer.concat(chunks);
};
/** Serve `handler` on a free port. `tls` ({ key, cert }) switches to HTTPS. */
export const listen = (handler, tls) =>
  new Promise((resolve) => {
    const server = (tls ? https : http).createServer(tls ?? {}, (req, res) =>
      handler(req, res).catch((err) => {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ message: String(err) }));
      })
    );
    server.listen(0, '127.0.0.1', () => resolve(server));
  });
async function until(fn, what, ms = 60_000) {
  const end = Date.now() + ms;
  for (;;) {
    try {
      if (await fn()) return;
    } catch {
      // not up yet
    }
    if (Date.now() > end) throw new Error(`timed out waiting for ${what}`);
    await new Promise((r) => setTimeout(r, 100));
  }
}

function pgBin() {
  const root = '/usr/lib/postgresql';
  if (process.env.PG_BIN) return process.env.PG_BIN;
  if (!existsSync(root)) throw new Error('Postgres 15+ not found. Set PG_BIN to its bin folder.');
  const version = readdirSync(root).sort((a, b) => Number(b) - Number(a))[0];
  return `${root}/${version}/bin`;
}

function postgrestBin() {
  if (process.env.POSTGREST_BIN) return process.env.POSTGREST_BIN;
  const dir = path.join(repo, 'node_modules/.cache/postgrest');
  const bin = path.join(dir, 'postgrest');
  if (!existsSync(bin)) {
    mkdirSync(dir, { recursive: true });
    const url = `https://github.com/PostgREST/postgrest/releases/download/${POSTGREST_VERSION}/postgrest-${POSTGREST_VERSION}-linux-static-x64.tar.xz`;
    execFileSync('curl', ['-fsSL', '-o', `${bin}.tar.xz`, url]);
    execFileSync('tar', ['xJf', `${bin}.tar.xz`, '-C', dir]);
  }
  return bin;
}

/** Every file of our own SQL, in the order a fresh install runs it. */
export const sqlFiles = () => [
  path.join(repo, 'supabase/schema.sql'),
  ...readdirSync(path.join(repo, 'supabase/migrations'))
    .filter((f) => f.endsWith('.sql'))
    .sort()
    .map((f) => path.join(repo, 'supabase/migrations', f)),
];

/** A Postgres cluster with our schema. `upTo` stops before the named migration (to prove old bugs). */
export async function startDatabase({ upTo } = {}) {
  const dir = mkdtempSync(path.join(tmpdir(), 'rankmap-pg-'));
  const port = await freePort();
  const asRoot = process.getuid?.() === 0;
  if (asRoot) execFileSync('chown', ['postgres', dir]);
  chmodSync(dir, 0o700);
  // Postgres refuses to run as root.
  const run = (cmd, args) =>
    asRoot
      ? execFileSync('runuser', ['-u', 'postgres', '--', `${pgBin()}/${cmd}`, ...args], { cwd: '/tmp', stdio: 'ignore' })
      : execFileSync(`${pgBin()}/${cmd}`, args, { stdio: 'ignore' });
  run('initdb', ['-D', `${dir}/data`, '-A', 'trust', '-U', 'postgres', '--no-sync']);
  run('pg_ctl', ['-D', `${dir}/data`, '-o', `-p ${port} -k ${dir} -c fsync=off`, '-l', `${dir}/log`, '-w', 'start']);

  const url = `postgres://postgres@127.0.0.1:${port}/postgres`;
  const pool = new pg.Pool({ connectionString: url, max: 30 });
  pool.on('error', () => {});
  const files = sqlFiles().filter((f) => !upTo || path.basename(f) < upTo || f.endsWith('schema.sql'));
  await pool.query(readFileSync(path.join(here, 'supabase-stub.sql'), 'utf8'));
  for (const file of files) {
    try {
      await pool.query(readFileSync(file, 'utf8'));
    } catch (err) {
      throw new Error(`${path.basename(file)}: ${err.message}`);
    }
  }

  return {
    pool,
    port,
    query: async (sql, params) => (await pool.query(sql, params)).rows,
    /** Run a query the way PostgREST does for a caller: their role plus their JWT claims. */
    async as(userId, sql, params) {
      const client = await pool.connect();
      const role = userId ? 'authenticated' : 'anon';
      try {
        await client.query('BEGIN');
        await client.query(`SET LOCAL ROLE ${role}`);
        await client.query(`SELECT set_config('request.jwt.claims', $1, true)`, [
          JSON.stringify({ sub: userId ?? undefined, role }),
        ]);
        const { rows } = await client.query(sql, params);
        await client.query('COMMIT');
        return rows;
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    },
    async addUser({ email = null, anonymous = false, ...profile } = {}) {
      const id = randomUUID();
      await pool.query('INSERT INTO auth.users (id, email, is_anonymous) VALUES ($1,$2,$3)', [id, email, anonymous]);
      for (const [column, value] of Object.entries(profile)) {
        await pool.query(`UPDATE public.profiles SET ${pg.escapeIdentifier(column)} = $1 WHERE id = $2`, [value, id]);
      }
      return id;
    },
    async stop() {
      await pool.end();
      run('pg_ctl', ['-D', `${dir}/data`, '-m', 'immediate', '-w', 'stop']);
      rmSync(dir, { recursive: true, force: true });
    },
  };
}

const userJson = (u) => ({
  id: u.id,
  aud: 'authenticated',
  role: 'authenticated',
  email: u.email ?? '',
  is_anonymous: u.is_anonymous,
  app_metadata: {},
  user_metadata: u.raw_user_meta_data ?? {},
  created_at: u.created_at,
});

/** The slice of the GoTrue HTTP API that the extension and functions call. */
function fakeAuth(db) {
  const session = (u) => ({
    access_token: signJwt({ sub: u.id, role: 'authenticated', aud: 'authenticated', is_anonymous: u.is_anonymous }),
    token_type: 'bearer',
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    refresh_token: u.id,
    user: userJson(u),
  });
  return async (method, url, body, token) => {
    const route = url.pathname;
    const claims = verifyJwt(token);
    const byId = async (id) => (await db.query('SELECT * FROM auth.users WHERE id::text = $1', [id]))[0];

    if (route === '/user' && method === 'GET') {
      const user = claims?.sub && (await byId(claims.sub));
      return user ? [200, userJson(user)] : [401, { error_code: 'bad_jwt', msg: 'invalid JWT' }];
    }
    if (route === '/signup') {
      try {
        const [user] = await db.query(
          'INSERT INTO auth.users (email, encrypted_password, is_anonymous) VALUES ($1,$2,$3) RETURNING *',
          [body.email ?? null, body.password ?? null, !body.email]
        );
        return [200, session(user)];
      } catch {
        return [422, { error_code: 'user_already_exists', msg: 'User already registered' }];
      }
    }
    if (route === '/token') {
      const [user] =
        url.searchParams.get('grant_type') === 'password'
          ? await db.query('SELECT * FROM auth.users WHERE email = $1 AND encrypted_password = $2', [body.email, body.password])
          : await db.query('SELECT * FROM auth.users WHERE id::text = $1', [body.refresh_token]);
      return user
        ? [200, session(user)]
        : [400, { error_code: 'invalid_credentials', msg: 'Invalid login credentials' }];
    }
    if (route === '/logout') return [204, null];

    if (claims?.role !== 'service_role') return [403, { error_code: 'not_admin', msg: 'User not allowed' }];
    if (route === '/admin/generate_link') {
      return [200, { action_link: `http://link.test/?email=${body.email}`, hashed_token: 'x', verification_type: 'magiclink' }];
    }
    const id = route.match(/^\/admin\/users\/([^/]+)$/)?.[1];
    const user = id && (await byId(id));
    if (!user) return [404, { error_code: 'user_not_found', msg: 'User not found' }];
    if (method === 'GET') return [200, userJson(user)];
    if (method === 'DELETE') {
      await db.query('DELETE FROM auth.users WHERE id = $1', [id]);
      return [200, {}];
    }
    try {
      const [updated] = await db.query(
        `UPDATE auth.users SET email = COALESCE($2, email), encrypted_password = COALESCE($3, encrypted_password),
           is_anonymous = CASE WHEN $2::text IS NULL THEN is_anonymous ELSE false END,
           banned_until = CASE WHEN $4::text = 'none' THEN NULL WHEN $4::text IS NULL THEN banned_until ELSE 'infinity' END
         WHERE id = $1 RETURNING *`,
        [id, body.email ?? null, body.password ?? null, body.ban_duration ?? null]
      );
      return [200, userJson(updated)];
    } catch {
      return [422, { error_code: 'email_exists', msg: 'A user with this email address has already been registered' }];
    }
  };
}

/** Full stack on one URL, laid out like a hosted project: /rest/v1, /auth/v1, /functions/v1. */
export async function startStack({ tls } = {}) {
  const db = await startDatabase();
  const [restPort, fnPort] = [await freePort(), await freePort()];
  const children = [];
  const logs = [];
  /** Set `offline = true` to drop every connection to the gateway. */
  const stack = { offline: false };

  const postgrest = spawn(postgrestBin(), [], {
    env: {
      PGRST_DB_URI: `postgres://authenticator:test@127.0.0.1:${db.port}/postgres`,
      PGRST_DB_SCHEMAS: 'public',
      PGRST_DB_ANON_ROLE: 'anon',
      PGRST_DB_MAX_ROWS: '1000', // the hosted default
      PGRST_JWT_SECRET: JWT_SECRET,
      PGRST_SERVER_PORT: String(restPort),
      PGRST_SERVER_HOST: '127.0.0.1',
    },
  });
  children.push(postgrest);

  /** Tests set `creem.respond` to choose how Creem answers, and read `creem.calls`. */
  const creem = { calls: [], respond: null };
  const creemServer = await listen(async (req, res) => {
    const body = JSON.parse((await readBody(req)).toString() || '{}');
    creem.calls.push(body);
    const [status, data] = creem.respond?.(body) ?? [200, { object: 'license', instance: { id: `inst_${creem.calls.length}` } }];
    res.writeHead(status, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(data));
  });

  const auth = fakeAuth(db);
  const proxy = (targetPort, req, res, pathname, body) =>
    new Promise((resolve, reject) => {
      const out = http.request(
        { host: '127.0.0.1', port: targetPort, path: pathname, method: req.method, headers: { ...req.headers, host: 'localhost' } },
        (r) => {
          res.writeHead(r.statusCode, { 'access-control-allow-origin': '*', ...r.headers });
          r.pipe(res);
          r.on('end', resolve);
        }
      );
      out.on('error', reject);
      out.end(body);
    });
  const requests = [];
  const handleGateway = async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const body = await readBody(req);
    requests.push(`${req.method} ${url.pathname}`);
    if (stack.offline) return req.socket.destroy();
    if (url.pathname.startsWith('/functions/v1/')) return proxy(fnPort, req, res, req.url.slice('/functions/v1'.length), body);
    if (req.method === 'OPTIONS') {
      res.writeHead(200, { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' });
      return res.end();
    }
    if (url.pathname.startsWith('/rest/v1/')) return proxy(restPort, req, res, req.url.slice('/rest/v1'.length), body);
    if (url.pathname.startsWith('/auth/v1/')) {
      const route = new URL(req.url.slice('/auth/v1'.length), 'http://localhost');
      const token = (req.headers.authorization ?? '').replace(/^Bearer /, '');
      const [status, data] = await auth(req.method, route, body.length ? JSON.parse(body) : {}, token);
      res.writeHead(status, { 'Content-Type': 'application/json', 'access-control-allow-origin': '*' });
      return res.end(data ? JSON.stringify(data) : undefined);
    }
    res.writeHead(404).end();
  };
  const gateway = await listen(handleGateway);
  const tlsGateway = tls && (await listen(handleGateway, tls));
  const url = `http://127.0.0.1:${gateway.address().port}`;
  const anonKey = ANON_KEY;

  const deno = spawn(
    path.join(repo, 'node_modules/.bin/deno'),
    ['run', '-A', '--no-lock', '--config', path.join(here, 'deno.json'), path.join(here, 'serve-functions.ts')],
    {
      env: {
        ...process.env,
        FUNCTIONS_PORT: String(fnPort),
        SUPABASE_URL: url,
        SUPABASE_ANON_KEY: anonKey,
        SUPABASE_SERVICE_ROLE_KEY: signJwt({ role: 'service_role' }),
        CREEM_WEBHOOK_SECRET: WEBHOOK_SECRET,
        CREEM_API_KEY: 'creem_test_local',
        CREEM_API_BASE_URL: `http://127.0.0.1:${creemServer.address().port}`,
        DENO_NO_UPDATE_CHECK: '1',
        NO_PROXY: '127.0.0.1,localhost',
        no_proxy: '127.0.0.1,localhost',
      },
    }
  );
  children.push(deno);
  for (const child of children) {
    child.stdout.on('data', (d) => logs.push(d.toString()));
    child.stderr.on('data', (d) => logs.push(d.toString()));
  }

  const stop = async () => {
    for (const child of children) child.kill('SIGKILL');
    for (const server of [gateway, tlsGateway, creemServer].filter(Boolean)) {
      server.closeAllConnections();
      server.close();
    }
    await db.stop();
  };
  try {
    await until(async () => (await fetch(`http://127.0.0.1:${restPort}/plan_limits`)).ok, 'PostgREST');
    await until(() => {
      if (deno.exitCode !== null) throw new Error('deno exited');
      return logs.some((l) => l.includes('functions ready'));
    }, 'edge functions', 90_000);
  } catch (err) {
    await stop();
    throw new Error(`${err.message}\n${logs.join('')}`);
  }

  Object.assign(stack, {
    db,
    url,
    tlsPort: tlsGateway?.address().port,
    anonKey,
    creem,
    logs,
    requests,
    stop,
    tokenFor: (userId) => signJwt({ sub: userId, role: 'authenticated', aud: 'authenticated' }),
    /** Call an edge function; `token` is the caller's JWT. */
    async call(name, body, { token, headers = {}, raw } = {}) {
      const res = await fetch(`${url}/functions/v1/${name}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers },
        body: raw ?? JSON.stringify(body),
      });
      const text = await res.text();
      let data = text;
      try {
        data = JSON.parse(text);
      } catch {
        // leave as text
      }
      return { status: res.status, data, headers: res.headers };
    },
    async webhook(payload, { secret = WEBHOOK_SECRET, signature } = {}) {
      const raw = JSON.stringify(payload);
      const sig = signature ?? createHmac('sha256', secret).update(raw).digest('hex');
      return this.call('creem-webhook', null, { raw, headers: { 'creem-signature': sig } });
    },
  });
  return stack;
}
